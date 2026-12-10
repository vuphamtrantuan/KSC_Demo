import { createAdminClient } from "@/lib/supabase/admin";
import {
  AGENT_CHAT_HOUR_LIMIT,
  type AgentChatQuota,
} from "@/lib/agentChatQuotaShared";

export {
  AGENT_CHAT_HOUR_LIMIT,
  type AgentChatQuota,
} from "@/lib/agentChatQuotaShared";

type QuotaRow = {
  allowed?: boolean;
  used?: number;
  limit?: number;
  remaining?: number;
  hourKey?: string;
  resetsAt?: string;
};

/**
 * Normalize RPC JSON into a stable quota snapshot for API/UI.
 */
export function normalizeQuota(
  raw: QuotaRow | null | undefined,
  fallbackLimit = AGENT_CHAT_HOUR_LIMIT,
): AgentChatQuota {
  const limit =
    typeof raw?.limit === "number" && raw.limit > 0 ? raw.limit : fallbackLimit;
  const used =
    typeof raw?.used === "number" && Number.isFinite(raw.used)
      ? Math.max(0, Math.floor(raw.used))
      : 0;
  const remaining =
    typeof raw?.remaining === "number" && Number.isFinite(raw.remaining)
      ? Math.max(0, Math.floor(raw.remaining))
      : Math.max(limit - used, 0);
  const allowed =
    typeof raw?.allowed === "boolean" ? raw.allowed : used < limit;
  return {
    allowed,
    used,
    limit,
    remaining,
    hourKey: String(raw?.hourKey ?? ""),
    resetsAt: String(raw?.resetsAt ?? ""),
  };
}

/**
 * Read the current calendar-hour counter without incrementing.
 */
export async function getAgentChatQuota(
  limit = AGENT_CHAT_HOUR_LIMIT,
): Promise<AgentChatQuota> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_agent_chat_quota", {
    p_limit: limit,
  });
  if (error) throw error;
  return normalizeQuota(data as QuotaRow, limit);
}

/**
 * Atomically consume one chat slot for the current VN calendar hour.
 */
export async function consumeAgentChatQuota(
  limit = AGENT_CHAT_HOUR_LIMIT,
): Promise<AgentChatQuota> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("consume_agent_chat_quota", {
    p_limit: limit,
  });
  if (error) throw error;
  return normalizeQuota(data as QuotaRow, limit);
}
