import { NextResponse } from "next/server";
import {
  DEMO_SESSION_COOKIE,
  decodeDemoSession,
  demoSessionCookieOptions,
  encodeDemoSession,
} from "@/lib/demoSession";
import type { DemoRole, SessionContext } from "@/lib/types";

const ROLES: DemoRole[] = ["broker", "manager", "executive", "reviewer"];

/**
 * POST — set demo session cookie (role picker).
 * Body: { role, brokerId?, departmentId? }
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    role?: string;
    brokerId?: string;
    departmentId?: string;
  } | null;

  if (!body?.role || !ROLES.includes(body.role as DemoRole)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const session: SessionContext = {
    role: body.role as DemoRole,
    brokerId: body.brokerId || undefined,
    departmentId: body.departmentId || undefined,
  };

  if (session.role === "broker" && !session.brokerId) {
    return NextResponse.json({ error: "brokerId required" }, { status: 400 });
  }
  if (session.role === "manager" && !session.departmentId) {
    return NextResponse.json(
      { error: "departmentId required" },
      { status: 400 },
    );
  }

  const res = NextResponse.json({ ok: true, session });
  res.cookies.set(
    DEMO_SESSION_COOKIE,
    encodeDemoSession(session),
    demoSessionCookieOptions(),
  );
  return res;
}

/** GET — current session (for client UI); does not expose signature internals. */
export async function GET(request: Request) {
  const raw = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${DEMO_SESSION_COOKIE}=`))
    ?.slice(DEMO_SESSION_COOKIE.length + 1);

  const session = decodeDemoSession(raw ? decodeURIComponent(raw) : null);
  if (!session) {
    return NextResponse.json({ session: null }, { status: 401 });
  }
  return NextResponse.json({ session });
}

/** DELETE — clear session (back to role picker). */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_SESSION_COOKIE, "", {
    ...demoSessionCookieOptions(0),
    maxAge: 0,
  });
  return res;
}
