/** Shared demo limit: one pool for all chat sessions. */
export const AGENT_CHAT_HOUR_LIMIT = 50;

export type AgentChatQuota = {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  hourKey: string;
  resetsAt: string;
};
