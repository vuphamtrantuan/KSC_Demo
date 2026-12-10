import { NextResponse } from "next/server";
import { AGENT_TOOL_NAMES, runAgentTool } from "@/lib/agentServices";

export const dynamic = "force-dynamic";

const NAMES = new Set<string>(AGENT_TOOL_NAMES);

function clip(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Read-only assistant tools.
 * POST or GET /api/agent-tools/:action
 * `query` is the page search string: role, brokerId, departmentId, pilot, dateFrom, dateTo, filterDept, team, broker.
 *
 * search_employees — name?, brokerId?, department?, team?
 * employee_kpi — brokerId, dateFrom?, dateTo? (dates only narrow inside the session)
 * rank_employees — metric? (overall|LIKE|SHARE|COMMENT|POST), direction? (lowest|highest), limit? (default 5, max 20)
 * department_summary — department? (id or name; empty uses the session scope)
 * platform_posts — date (YYYY-MM-DD), department? One day of posts by platform. Not the screen period.
 * backlog — no extra inputs
 * rules — no extra inputs
 * today_tasks — brokerId? Vietnam calendar day, not the screen filter
 */
async function readCall(request: Request): Promise<{ query: string; args: Record<string, unknown> }> {
  const url = new URL(request.url);
  let body: Record<string, unknown> = {};
  if (request.method === "POST") {
    const parsed = await request.json().catch(() => null);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  }
  const query = clip(String(body.query ?? url.searchParams.get("query") ?? ""), 2000);
  const args: Record<string, unknown> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key !== "query") args[key] = value;
  }
  for (const [key, value] of Object.entries(body)) {
    if (key !== "query") args[key] = value;
  }
  return { query, args };
}

async function handle(request: Request, action: string) {
  if (!NAMES.has(action)) {
    return NextResponse.json({ error: "unknown_tool" }, { status: 404 });
  }
  try {
    const { query, args } = await readCall(request);
    const result = await runAgentTool(query, action, args);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (/sk-ant|eyJ|service_role|supabase/i.test(message)) console.error("agent tool", action);
    else console.error("agent tool", action, message.slice(0, 180));
    return NextResponse.json({ error: "unavailable" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ action: string }> },
) {
  const { action } = await ctx.params;
  return handle(request, action);
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ action: string }> },
) {
  const { action } = await ctx.params;
  return handle(request, action);
}
