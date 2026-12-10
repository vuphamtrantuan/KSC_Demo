import { ROLE_LABEL } from "./access";
import { withFilters, withSession } from "./filters";
import type { DemoRole } from "./types";

/**
 * Local catalog for the assistant reply.
 * The model returns this shape. The app renders text, metric, and link.
 * Field names are local. They are not A2UI protocol messages.
 */

export type DemoTone = "miss" | "pend" | "ok" | "neutral";

export type DemoPart =
  | { kind: "text"; text: string }
  | {
      kind: "metric";
      label: string;
      value: string;
      hint?: string;
      tone: DemoTone;
      /** Detail link kept on this card, not as a separate button. */
      href?: string;
      action?: string;
    }
  | { kind: "link"; label: string; href: string };

export type DemoSurface = {
  id: string;
  title: string;
  parts: DemoPart[];
};

export type ReplyUsage = {
  responseMs: number;
  inputTokens: number;
  outputTokens: number;
};

export type ChatTurn = {
  id: string;
  role: "user" | "agent";
  text: string;
  surface?: DemoSurface;
  /** Present on a model reply. Welcome and local fallbacks omit it. */
  usage?: ReplyUsage;
};

/** Keep a stored usage line only when every count is a real number. */
export function replyUsage(value: unknown): ReplyUsage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;
  const responseMs = Number(row.responseMs);
  const inputTokens = Number(row.inputTokens);
  const outputTokens = Number(row.outputTokens);
  if (![responseMs, inputTokens, outputTokens].every((n) => Number.isFinite(n) && n >= 0)) {
    return undefined;
  }
  return {
    responseMs: Math.round(responseMs),
    inputTokens: Math.round(inputTokens),
    outputTokens: Math.round(outputTokens),
  };
}

/** One line above an assistant reply: wait time and tokens spent on that answer. */
export function formatReplyMeta(usage: ReplyUsage): string {
  const time =
    usage.responseMs < 1000
      ? `${usage.responseMs} ms`
      : `${(usage.responseMs / 1000).toLocaleString("vi-VN", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })} giây`;
  const fmt = (n: number) => n.toLocaleString("vi-VN");
  const total = usage.inputTokens + usage.outputTokens;
  return `${time} · ${fmt(total)} token (${fmt(usage.inputTokens)} vào, ${fmt(usage.outputTokens)} ra)`;
}

export const A2UI_DEMO_STORAGE_KEY = "ksc-agent-chat-v1";

/**
 * Storage key for one demo session.
 * Executive shares nothing with a manager or a broker, and two brokers do not share a transcript.
 */
export function chatStorageKey(query: string): string {
  const sp = new URLSearchParams(query);
  const role = sp.get("role") || "executive";
  if (role === "broker") {
    return `${A2UI_DEMO_STORAGE_KEY}:broker:${sp.get("brokerId") || ""}`;
  }
  if (role === "manager") {
    return `${A2UI_DEMO_STORAGE_KEY}:manager:${sp.get("departmentId") || ""}`;
  }
  if (role === "reviewer") return `${A2UI_DEMO_STORAGE_KEY}:reviewer`;
  return `${A2UI_DEMO_STORAGE_KEY}:executive`;
}

export const DEMO_PROMPTS = [
  {
    id: "backlog",
    label: "Tồn đọng",
    text: "Tồn đọng minh chứng đang là bao nhiêu?",
  },
  {
    id: "kpi",
    label: "KPI 10/12",
    text: "MG001 ngày 10/12 đang thiếu gì?",
  },
  {
    id: "rules",
    label: "Quy định",
    text: "Quy định bài đăng đang áp dụng thế nào?",
  },
  {
    id: "rule-edit",
    label: "Sửa quy định",
    text: "Tăng LIKE lên 3 mỗi ngày",
  },
  {
    id: "department",
    label: "Phòng tôi",
    text: "Tổng hợp phòng của tôi",
  },
  {
    id: "compare",
    label: "Sai giờ",
    text: "Thiếu khối lượng khác Sai giờ thế nào?",
  },
  {
    id: "audit",
    label: "Nhật ký",
    text: "Mở nhật ký",
  },
] as const;

export const WELCOME_TURN: ChatTurn = {
  id: "welcome",
  role: "agent",
  text: "Hỏi tồn đọng minh chứng, KPI trong kỳ đang mở, quy định, hoặc tổng hợp phòng.",
};

/** Shown when a reply cannot be read. No detail from the failed call. */
export function productErrorTurn(): ChatTurn {
  return {
    id: `error-${Date.now().toString(36)}`,
    role: "agent",
    text: "Chưa trả lời được, thử lại.",
  };
}

/**
 * Fold accents so keyword matching accepts either spelling.
 * đ/Đ does not decompose, so it is mapped to d after the accent strip.
 */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d");
}

function surfaceId(kind: string): string {
  return `${kind}-${Date.now().toString(36)}`;
}

function readRole(sp: URLSearchParams): DemoRole | "" {
  const role = sp.get("role") || "";
  if (
    role === "broker" ||
    role === "manager" ||
    role === "executive" ||
    role === "reviewer"
  ) {
    return role;
  }
  return "";
}

/** LIKE target in an imperative sentence. Missing number stays on 3. */
function proposedLike(q: string): string {
  const match = q.match(/like(?:\s+len)?\s+(\d+)/) || q.match(/len\s+(\d+)/);
  const n = match ? Number(match[1]) : 3;
  if (!Number.isInteger(n) || n < 0 || n > 99) return "3";
  return String(n);
}

/**
 * Last unconfirmed LIKE draft in this chat.
 */
function pendingLikeTarget(prior: ChatTurn[]): string | null {
  let target: string | null = null;
  for (const turn of prior) {
    if (turn.surface?.id === "rule-draft") {
      const proposed = turn.surface.parts.find(
        (part) => part.kind === "metric" && part.label === "Đề xuất LIKE",
      );
      target = proposed && proposed.kind === "metric" ? proposed.value : "3";
    }
    if (turn.surface?.id === "rule-ack") target = null;
  }
  return target;
}

function isConfirm(q: string): boolean {
  return /^(xac nhan|ap dung)( (xac nhan|ap dung|di|luu|lenh))*$/.test(q);
}

const DEPT_NAME: Record<string, string> = {
  PKD01: "Phòng kinh doanh 01",
  PKD02: "Phòng kinh doanh 02",
};

function ruleDraft(sp: URLSearchParams, nextLike: string): ChatTurn {
  return {
    id: surfaceId("rule-draft"),
    role: "agent",
    text: `Đề xuất LIKE mỗi ngày là ${nextLike}. Chưa áp dụng.`,
    surface: {
      id: "rule-draft",
      title: `Đề xuất LIKE ${nextLike}`,
      parts: [
        {
          kind: "text",
          text: "Chưa áp dụng. Mở Quy định để lưu chỉ tiêu.",
        },
        {
          kind: "metric",
          label: "Đề xuất LIKE",
          value: nextLike,
          hint: "mỗi ngày",
          tone: "ok",
        },
        { kind: "link", label: "Mở quy định", href: withSession("/rules", sp) },
      ],
    },
  };
}

function ruleAck(sp: URLSearchParams, nextLike: string): ChatTurn {
  return {
    id: surfaceId("rule-ack"),
    role: "agent",
    text: "Chưa áp dụng. Mở Quy định để lưu.",
    surface: {
      id: "rule-ack",
      title: "Chưa áp dụng",
      parts: [
        {
          kind: "text",
          text: `Đề xuất LIKE ${nextLike} mỗi ngày vẫn chờ lưu trên Quy định.`,
        },
        { kind: "link", label: "Mở quy định", href: withSession("/rules", sp) },
      ],
    },
  };
}

function departmentHref(sp: URLSearchParams, departmentId: string): string {
  return withFilters("/monitor", sp, {
    filterDept: departmentId,
    broker: null,
    team: null,
  });
}

function departmentReply(sp: URLSearchParams): ChatTurn {
  const role = readRole(sp);
  const departmentId = sp.get("departmentId") || sp.get("filterDept") || "";
  const brokerId = sp.get("brokerId") || "";

  if (role === "broker") {
    const href = brokerId
      ? withFilters("/monitor", sp, { brokerId, broker: null })
      : withSession("/monitor", sp);
    return {
      id: surfaceId("dept-self"),
      role: "agent",
      text: "Phiên là nhân viên. Mở KPI cá nhân.",
      surface: {
        id: "dept-self",
        title: brokerId ? `Nhân viên ${brokerId}` : "Phiên nhân viên",
        parts: [
          {
            kind: "text",
            text: brokerId
              ? `Phiên là nhân viên ${brokerId}.`
              : "Phiên là nhân viên. Mở giám sát theo phiên.",
          },
          { kind: "link", label: "Mở KPI cá nhân", href },
        ],
      },
    };
  }

  if (!departmentId) {
    return {
      id: surfaceId("dept"),
      role: "agent",
      text: "Chưa chọn phòng. Mở giám sát để xem từng phòng.",
      surface: {
        id: "dept",
        title: "Chưa chọn phòng",
        parts: [
          { kind: "link", label: "Mở giám sát", href: withSession("/monitor", sp) },
        ],
      },
    };
  }

  const name = DEPT_NAME[departmentId] ?? departmentId;
  const who = role ? ROLE_LABEL[role] : "Phiên";
  return {
    id: surfaceId("dept"),
    role: "agent",
    text: `Tổng hợp ${name}.`,
    surface: {
      id: "dept",
      title: name,
      parts: [
        { kind: "text", text: `${who} · ${departmentId}.` },
        { kind: "link", label: "Mở phòng", href: departmentHref(sp, departmentId) },
      ],
    },
  };
}

function compareReply(sp: URLSearchParams): ChatTurn {
  return {
    id: surfaceId("compare"),
    role: "agent",
    text: "Thiếu là chưa đủ bài. Sai giờ là đủ bài nhưng ngoài khung.",
    surface: {
      id: "compare",
      title: "Thiếu và Sai giờ",
      parts: [
        {
          kind: "text",
          text: "Thiếu khi bài đã xác minh chưa tới chỉ tiêu. Sai giờ khi đã đủ bài xác minh nhưng nằm ngoài khung, nên không tính đủ in_window.",
        },
        { kind: "metric", label: "Thiếu", value: "chưa đủ", hint: "verified < target", tone: "miss" },
        { kind: "metric", label: "Sai giờ", value: "ngoài khung", hint: "verified ≥ target", tone: "pend" },
        { kind: "link", label: "Mở bản ghi", href: withSession("/records", sp) },
      ],
    },
  };
}

function auditReply(sp: URLSearchParams): ChatTurn {
  const blocked = readRole(sp) === "broker";
  return {
    id: surfaceId("audit"),
    role: "agent",
    text: blocked
      ? "Nhật ký không mở cho nhân viên."
      : "Mở nhật ký nguồn và thay đổi quy định.",
    surface: {
      id: "audit",
      title: "Nhật ký",
      parts: [
        {
          kind: "text",
          text: blocked
            ? "Phiên là nhân viên. Nhật ký dành cho trưởng phòng, ban điều hành và reviewer."
            : "Nhật ký nguồn và thay đổi quy định.",
        },
        { kind: "link", label: "Mở nhật ký", href: withSession("/audit", sp) },
      ],
    },
  };
}

/**
 * Offline replies when the assistant route is unreachable.
 * Navigation only. Counts and targets stay on the live answer.
 */
export function replyFor(
  text: string,
  query: string,
  prior: ChatTurn[] = [],
): ChatTurn {
  const q = fold(text).trim().replace(/[.!?]+$/g, "");
  const sp = new URLSearchParams(query);

  if (/tang like|sua quy dinh|dieu chinh like|like len\s+\d+/.test(q)) {
    return ruleDraft(sp, proposedLike(q));
  }

  const pendingLike = pendingLikeTarget(prior);
  if (isConfirm(q) && pendingLike) return ruleAck(sp, pendingLike);

  if (/sai gio|thieu khoi luong|ngoai khung/.test(q)) return compareReply(sp);

  if (/phong cua toi|tong hop phong|tong hop pkd/.test(q)) return departmentReply(sp);

  if (/nhat ky/.test(q)) return auditReply(sp);

  if (/quy dinh|khung gio|bai dang/.test(q)) {
    return {
      id: surfaceId("rules"),
      role: "agent",
      text: "Quy định bài đăng đang áp dụng trên màn Quy định.",
      surface: {
        id: "rules",
        title: "Quy định bài đăng",
        parts: [{ kind: "link", label: "Mở quy định", href: withSession("/rules", sp) }],
      },
    };
  }

  if (/ton dong|hang doi|minh chung|cho duyet|khong the xac minh/.test(q)) {
    return {
      id: surfaceId("backlog"),
      role: "agent",
      text: "Tồn đọng minh chứng nằm ở hàng đợi duyệt.",
      surface: {
        id: "backlog",
        title: "Số lượng tồn đọng",
        parts: [{ kind: "link", label: "Mở hàng đợi", href: withSession("/queue", sp) }],
      },
    };
  }

  if (/mg001|10\/12|2026-12-10|thieu|kpi ca nhan/.test(q)) {
    return {
      id: surfaceId("kpi"),
      role: "agent",
      text: "Mở giám sát để xem chỉ tiêu và kết quả.",
      surface: {
        id: "kpi-day",
        title: "Giám sát KPI",
        parts: [
          {
            kind: "link",
            label: "Mở giám sát",
            href: withFilters("/monitor", sp, {
              brokerId: "MG001",
              broker: "MG001",
              dateFrom: "2026-12-10",
              dateTo: "2026-12-10",
              pilot: "1",
            }),
          },
        ],
      },
    };
  }

  return {
    id: surfaceId("help"),
    role: "agent",
    text: "Hỏi tồn đọng, KPI, quy định, tổng hợp phòng, hoặc nhật ký.",
  };
}
