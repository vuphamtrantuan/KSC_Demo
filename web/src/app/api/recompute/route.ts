import { NextResponse } from "next/server";
import { recomputeScores } from "@/lib/recompute";

/** POST /api/recompute — rebuild score_daily from logs + rules. */
export async function POST() {
  try {
    const result = await recomputeScores();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
