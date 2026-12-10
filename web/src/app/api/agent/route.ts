import { NextResponse } from "next/server";
import {
  AGENT_CHAT_HOUR_LIMIT,
  consumeAgentChatQuota,
  type AgentChatQuota,
} from "@/lib/agentChatQuota";
import { loadAgentContext } from "@/lib/agentContext";
import {
  AGENT_TOOLS,
  RANK_DEFINITION,
  alignPlatformInput,
  alignRankInput,
  asksEmployeeRank,
  asksPlatformPosts,
  asksTodayWork,
  runAgentTool,
} from "@/lib/agentServices";
import { parseModelPayload } from "@/lib/agentSurface";

const MODEL = "claude-sonnet-5-5";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOOL_ROUNDS = 4;

export const dynamic = "force-dynamic";
export const maxDuration = 180;

type IncomingTurn = { role?: string; text?: string };

type ContentBlock = {
  type?: string;
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
};

type ToolUse = { id: string; name: string; input: unknown };

type ToolResult = {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  is_error?: boolean;
};

type AnthropicContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "tool_use"; id: string; name: string; input: unknown }
      | ToolResult
    >;

type AnthropicMessage = { role: "user" | "assistant"; content: AnthropicContent };

type TokenUse = { inputTokens: number; outputTokens: number };

type ModelResult =
  | { ok: true; stopReason: string; content: ContentBlock[]; usage: TokenUse }
  | { ok: false; status: number; errorType: string };

function readUsage(payload: {
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}): TokenUse {
  const usage = payload.usage ?? {};
  const input =
    Number(usage.input_tokens ?? 0) +
    Number(usage.cache_creation_input_tokens ?? 0) +
    Number(usage.cache_read_input_tokens ?? 0);
  const output = Number(usage.output_tokens ?? 0);
  return {
    inputTokens: Number.isFinite(input) ? input : 0,
    outputTokens: Number.isFinite(output) ? output : 0,
  };
}

function systemPrompt(): string {
  return [
    "Bạn là trợ lý giám sát truyền thông của AVI Realty.",
    "Trả lời bằng tiếng Việt về KPI, tồn đọng minh chứng, quy định đang áp dụng, tổng hợp phòng hoặc nhân viên, và khác biệt Thiếu với Sai giờ.",
    "Thiếu: bài đã xác minh chưa tới chỉ tiêu. Sai giờ: đã đủ bài xác minh nhưng nằm ngoài khung giờ, nên không tính đủ in_window.",
    "Số liệu chỉ lấy từ kết quả tool trong lượt này. Khối PHIÊN mô tả vai trò, kỳ và bộ lọc, không chứa KPI từng người.",
    "Khi dataScope khác employee, brokerId trong PHIÊN không thu hẹp danh sách. Tool đã cắt đúng phạm vi phiên.",
    "Không nói là thiếu số liệu từng nhân viên. search_employees, employee_kpi và rank_employees đọc người trong phạm vi phiên.",
    "Trước khi kết luận một nhân viên thấp nhất hoặc cao nhất, bắt buộc gọi rank_employees. employee_kpi chỉ dùng khi cần đủ metric của một mã đã biết.",
    RANK_DEFINITION,
    "Trong rank_employees, leaderCount dòng đầu là nhóm thấp nhất hoặc cao nhất. sameRatioCount là số người cùng tỷ lệ, kể cả phần bị cắt. Nếu tied, nói rõ đang hòa và liệt kê các dòng đầu. Kèm phòng và figure.",
    "Mỗi môi giới là một metric. Nút xem người đó nằm trong chính metric đó: href là link của người, action là «Xem chi tiết». Không tạo link riêng sau danh sách. Link riêng chỉ dành cho một trang chung.",
    "POST trên bảng là verified/target của dòng tổng. Đạt POST khi cả bài chế biến và bài tự phát triển đều đạt.",
    "today trong PHIÊN là ngày lịch Việt Nam. dateFrom và dateTo chỉ là kỳ đang lọc trên màn hình. Không gọi kỳ lọc là hôm nay khi today nằm ngoài khoảng đó.",
    "Câu hỏi hôm nay cần làm gì, việc hôm nay, hoặc công việc hôm nay: bắt buộc gọi today_tasks. Việc còn lại là các dòng status khác verified. Không lấy employee_kpi hoặc department_summary của kỳ lọc để trả lời câu đó. backlog không phải danh sách việc hôm nay.",
    "department_summary là KPI phòng trong kỳ đang lọc, theo metric, không tách ngày hay nền tảng. Với phiên nhân viên, đó chỉ là số của người đó.",
    "Câu thống kê số bài theo nền tảng, hoặc số bài của một phòng trong một ngày: bắt buộc gọi platform_posts. date là ngày người dùng nêu, ví dụ 09/12 là 2026-12-09. Không trả lời câu đó bằng department_summary. Số bài là các dòng platforms: verified là bài đã xác minh, tách Facebook, TikTok, YouTube, Zalo.",
    "backlog là hồ sơ chờ duyệt và tương tác không thể xác minh của đúng phạm vi phiên, không cắt theo kỳ KPI. rules là quy định đang áp dụng. Không trộn các nguồn.",
    "error outside_scope: người hoặc phòng nằm ngoài phiên. Nói không xem được trong phạm vi này. error unavailable: bỏ khối đó, không điền số thay thế.",
    "Lệnh đổi quy định (ví dụ tăng LIKE): không ghi nhận là đã lưu. Gọi rules để lấy minPerDay của LIKE, rồi thẻ xác nhận chỉ tiêu hiện tại và chỉ tiêu đề xuất. Dùng lời «Chưa áp dụng. Mở Quy định để lưu.»",
    "Nếu người dùng nói xác nhận hoặc áp dụng, vẫn chưa lưu. Nhắc mở Quy định. Không nói đã cập nhật hệ thống.",
    "href của một nhân viên lấy từ href của tool. href khác chỉ được là đường dẫn tương đối trong links. Không URL ngoài.",
    "Không dùng các chữ: demo, minh họa, gắn sẵn, chưa đọc database, không gọi model, ý tưởng A2UI.",
    "Khi cần tool: gọi tool, không viết JSON. Khi đã có kết quả và dừng tool: chỉ một JSON, không markdown, không chữ ngoài JSON:",
    '{"text":"câu ngắn","surface":{"id":"rank","title":"tiêu đề","parts":[{"kind":"text","text":"..."},{"kind":"metric","label":"...","value":"...","hint":"...","tone":"miss"},{"kind":"link","label":"...","href":"/monitor"}]}}',
    "kind chỉ là text, metric, hoặc link. tone chỉ là miss, pend, ok, neutral. miss khi thiếu chỉ tiêu hoặc tỷ lệ thấp, pend khi chờ duyệt, ok khi đạt, neutral khi trung tính.",
  ].join("\n");
}

function clip(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Alternate user and assistant turns, then attach the session card to the new question.
 */
function buildMessages(
  turns: IncomingTurn[],
  message: string,
  contextJson: string,
): AnthropicMessage[] {
  const messages: AnthropicMessage[] = [];
  for (const turn of turns.slice(-8)) {
    const text = clip(String(turn.text ?? ""), 800);
    if (!text) continue;
    const role = turn.role === "agent" || turn.role === "assistant" ? "assistant" : "user";
    const last = messages[messages.length - 1];
    if (last && last.role === role && typeof last.content === "string") {
      last.content = `${last.content}\n${text}`;
    } else messages.push({ role, content: text });
  }
  if (messages[0]?.role === "assistant") messages.shift();

  const content = `PHIÊN\n${contextJson}\n\nCÂU HỎI\n${message}`;
  const last = messages[messages.length - 1];
  if (last?.role === "user" && typeof last.content === "string") {
    last.content = `${last.content}\n${content}`;
  } else messages.push({ role: "user", content });
  return messages;
}

function upstreamErrorType(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "unknown";
  const body = payload as { type?: string; error?: { type?: string } };
  return body.error?.type || body.type || "unknown";
}

function toolUses(content: ContentBlock[]): ToolUse[] {
  return content.flatMap((block) => {
    if (block.type !== "tool_use" || !block.id || !block.name) return [];
    return [{ id: block.id, name: block.name, input: block.input ?? {} }];
  });
}

function assistantContent(content: ContentBlock[]): AnthropicContent {
  const blocks: Array<
    | { type: "text"; text: string }
    | { type: "tool_use"; id: string; name: string; input: unknown }
  > = [];
  for (const block of content) {
    if (block.type === "text" && block.text) {
      blocks.push({ type: "text", text: block.text });
    } else if (block.type === "tool_use" && block.id && block.name) {
      blocks.push({
        type: "tool_use",
        id: block.id,
        name: block.name,
        input: block.input ?? {},
      });
    }
  }
  return blocks;
}

function textOf(content: ContentBlock[]): string {
  return content
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
}

function logQuiet(scope: string, error: unknown) {
  const message = error instanceof Error ? error.message : "unknown";
  if (/sk-ant|eyJ|service_role|supabase/i.test(message)) console.error(scope);
  else console.error(scope, message.slice(0, 180));
}

async function complete(
  apiKey: string,
  messages: AnthropicMessage[],
  tools: boolean,
): Promise<ModelResult> {
  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      system: systemPrompt(),
      messages,
      ...(tools ? { tools: AGENT_TOOLS, tool_choice: { type: "auto" } } : {}),
    }),
    signal: AbortSignal.timeout(50000),
  });

  if (!upstream.ok) {
    let errorType = "unknown";
    let errorMessage = "";
    try {
      const body = (await upstream.json()) as { error?: { message?: string } };
      errorType = upstreamErrorType(body);
      errorMessage = String(body.error?.message ?? "")
        .replace(/sk-ant\S*/gi, "[redacted]")
        .slice(0, 240);
    } catch {
      errorType = "unreadable";
    }
    console.error("agent upstream", upstream.status, errorType, errorMessage);
    return { ok: false, status: upstream.status, errorType };
  }

  const payload = (await upstream.json()) as {
    stop_reason?: string;
    content?: ContentBlock[];
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_creation_input_tokens?: number;
      cache_read_input_tokens?: number;
    };
  };
  return {
    ok: true,
    stopReason: payload.stop_reason ?? "",
    content: payload.content ?? [],
    usage: readUsage(payload),
  };
}

async function executeTool(
  pageQuery: string,
  message: string,
  tool: ToolUse,
): Promise<ToolResult> {
  try {
    const raw = asArgs(tool.input);
    const args =
      tool.name === "rank_employees"
        ? alignRankInput(message, raw)
        : tool.name === "platform_posts"
          ? alignPlatformInput(message, raw)
          : tool.input;
    const result = await runAgentTool(pageQuery, tool.name, args);
    return {
      type: "tool_result",
      tool_use_id: tool.id,
      content: JSON.stringify(result).slice(0, 12000),
    };
  } catch (error) {
    logQuiet(`agent tool ${tool.name}`, error);
    return {
      type: "tool_result",
      tool_use_id: tool.id,
      is_error: true,
      content: JSON.stringify({ error: "unavailable" }),
    };
  }
}

function asArgs(input: unknown): Record<string, unknown> {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    return input as Record<string, unknown>;
  }
  return {};
}

/**
 * POST /api/agent — answer from session tools via the Messages API.
 * Rule edits are not written here. The rules screen owns that save.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      message?: string;
      query?: string;
      turns?: IncomingTurn[];
    };
    const message = clip(String(body.message ?? ""), 2000);
    if (!message) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ ok: false }, { status: 503 });
    }

    let quota: AgentChatQuota;
    try {
      quota = await consumeAgentChatQuota(AGENT_CHAT_HOUR_LIMIT);
    } catch (error) {
      logQuiet("agent quota", error);
      return NextResponse.json({ ok: false, error: "quota_unavailable" }, { status: 503 });
    }
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, error: "quota", quota },
        { status: 429 },
      );
    }

    // Identity + filters from cookies only — ignore client query for auth.
    const context = await loadAgentContext();
    const pageQuery = context.pageQuery;
    const contextJson = JSON.stringify(context).slice(0, 14000);
    const messages = buildMessages(Array.isArray(body.turns) ? body.turns : [], message, contextJson);
    const started = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    const rankQuestion = asksEmployeeRank(message);
    const todayQuestion = asksTodayWork(message);
    const platformQuestion = asksPlatformPosts(message);
    let toolRounds = 0;
    let usedPersonTool = false;
    let usedTodayTool = false;
    let usedPlatformTool = false;
    let reminded = false;
    let finalText = "";

    while (toolRounds <= MAX_TOOL_ROUNDS) {
      const allowTools = toolRounds < MAX_TOOL_ROUNDS;
      const result = await complete(apiKey, messages, allowTools);
      if (!result.ok) {
        const status = result.status === 401 ? 401 : 502;
        return NextResponse.json(
          { ok: false, status: result.status, errorType: result.errorType },
          { status },
        );
      }
      inputTokens += result.usage.inputTokens;
      outputTokens += result.usage.outputTokens;
      if (result.stopReason === "max_tokens" && toolUses(result.content).length === 0) {
        console.error("agent parse", "max_tokens");
        return NextResponse.json({ ok: false, error: "invalid" }, { status: 422 });
      }

      const calls = allowTools ? toolUses(result.content) : [];
      if (calls.length > 0) {
        const replay = assistantContent(result.content);
        if (Array.isArray(replay) && replay.length > 0) {
          messages.push({ role: "assistant", content: replay });
        }
        const results = await Promise.all(
          calls.map((tool) => executeTool(pageQuery, message, tool)),
        );
        if (calls.some((tool) => tool.name === "rank_employees" || tool.name === "employee_kpi")) {
          usedPersonTool = true;
        }
        if (calls.some((tool) => tool.name === "today_tasks")) usedTodayTool = true;
        if (calls.some((tool) => tool.name === "platform_posts")) usedPlatformTool = true;
        messages.push({ role: "user", content: results });
        toolRounds += 1;
        continue;
      }

      const text = textOf(result.content);
      if (todayQuestion && !usedTodayTool && !reminded && toolRounds < MAX_TOOL_ROUNDS) {
        reminded = true;
        messages.push({
          role: "assistant",
          content: text || "Chưa gọi tool.",
        });
        messages.push({
          role: "user",
          content:
            "Hãy gọi today_tasks. Hôm nay là trường today, không phải kỳ dateFrom–dateTo. Việc còn lại là các task không verified. Sau kết quả tool, chỉ trả một JSON.",
        });
        continue;
      }

      if (platformQuestion && !usedPlatformTool && !reminded && toolRounds < MAX_TOOL_ROUNDS) {
        reminded = true;
        messages.push({
          role: "assistant",
          content: text || "Chưa gọi tool.",
        });
        messages.push({
          role: "user",
          content:
            "Hãy gọi platform_posts với date đúng ngày trong câu hỏi. Số bài lấy từ platforms, không lấy department_summary. Sau kết quả tool, chỉ trả một JSON.",
        });
        continue;
      }

      if (rankQuestion && !usedPersonTool && !reminded && toolRounds < MAX_TOOL_ROUNDS) {
        reminded = true;
        messages.push({
          role: "assistant",
          content: text || "Chưa gọi tool.",
        });
        messages.push({
          role: "user",
          content:
            "Hãy gọi rank_employees trước khi trả lời ai thấp nhất hoặc cao nhất. Nếu câu hỏi nêu một metric thì truyền metric đó. Sau kết quả tool, chỉ trả một JSON.",
        });
        continue;
      }

      finalText = text;
      break;
    }

    const parsed = parseModelPayload(finalText, pageQuery);
    if (!parsed) {
      const preview = finalText.replace(/sk-ant\S*/gi, "[redacted]").slice(0, 240);
      console.error("agent parse", "invalid", preview);
      return NextResponse.json({ ok: false, error: "invalid" }, { status: 422 });
    }
    return NextResponse.json({
      ...parsed,
      quota,
      usage: {
        responseMs: Date.now() - started,
        inputTokens,
        outputTokens,
      },
    });
  } catch (error) {
    logQuiet("agent route failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
