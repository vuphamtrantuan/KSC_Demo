import { NextResponse } from "next/server";
import { hardResetFixture } from "@/lib/resetFixture";

export const maxDuration = 300;

const RESET_PASSWORD =
  process.env.RESET_DATA_PASSWORD?.trim() || "0902452024";

/**
 * POST /api/reset-data — drop demo-marked rows (or full reseed if the DB is empty) and recompute KPI.
 * Body: { password: string }
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      password?: string;
      full?: boolean;
    } | null;
    if (!body?.password || body.password !== RESET_PASSWORD) {
      return NextResponse.json(
        { ok: false, error: "Sai mật khẩu — không thể hard reset" },
        { status: 401 },
      );
    }

    const result = await hardResetFixture({ full: body.full === true });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
