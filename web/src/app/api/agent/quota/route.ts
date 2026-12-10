import { NextResponse } from "next/server";
import {
  AGENT_CHAT_HOUR_LIMIT,
  getAgentChatQuota,
} from "@/lib/agentChatQuota";

export const dynamic = "force-dynamic";

/**
 * GET /api/agent/quota — current shared hourly chat counter (VN calendar hour).
 */
export async function GET() {
  try {
    const quota = await getAgentChatQuota(AGENT_CHAT_HOUR_LIMIT);
    return NextResponse.json({ ok: true, quota });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("agent quota", message.slice(0, 180));
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
