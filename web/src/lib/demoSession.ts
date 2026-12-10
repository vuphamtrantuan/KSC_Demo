import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { DEMO_SESSION_COOKIE } from "./demoSessionConstants";
import type { DemoRole, SessionContext } from "./types";

export { DEMO_SESSION_COOKIE };

const SECRET = process.env.DEMO_SESSION_SECRET || "avi-demo-session-dev";

const ROLES: DemoRole[] = ["broker", "manager", "executive", "reviewer"];

/**
 * Sign demo session for httpOnly cookie (stops casual URL privilege escalation).
 */
export function encodeDemoSession(session: SessionContext): string {
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/**
 * Verify and parse demo session cookie value.
 */
export function decodeDemoSession(raw: string | undefined | null): SessionContext | null {
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expect = createHmac("sha256", SECRET).update(payload).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const json = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as SessionContext;
    if (!ROLES.includes(json.role)) return null;
    return {
      role: json.role,
      brokerId: json.brokerId || undefined,
      departmentId: json.departmentId || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Read verified demo session from request cookies (App Router).
 */
export async function getDemoSession(): Promise<SessionContext | null> {
  const jar = await cookies();
  return decodeDemoSession(jar.get(DEMO_SESSION_COOKIE)?.value);
}

export function demoSessionCookieOptions(maxAgeSec = 60 * 60 * 12) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSec,
  };
}
