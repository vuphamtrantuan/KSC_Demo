import { NextResponse, type NextRequest } from "next/server";
import { DEMO_SESSION_COOKIE } from "@/lib/demoSessionConstants";

/**
 * Require demo session cookie for monitoring screens.
 * Full HMAC verify happens in Node (getDemoSession); Edge only checks presence.
 * Identity is never taken from URL role / brokerId / departmentId.
 * Strip all page query strings so filters/identity cannot be spoofed via URL.
 * The home portal, pitch deck (/pitch), and quotation module need no session.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === "/" ||
    pathname === "/pitch" ||
    pathname.startsWith("/pitch/") ||
    pathname === "/quotation" ||
    pathname.startsWith("/quotation/") ||
    pathname.startsWith("/api/demo-session") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const raw = request.cookies.get(DEMO_SESSION_COOKIE)?.value;
  if (!raw || !raw.includes(".")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Defense: clean address bar — no query on app screens.
  if (request.nextUrl.search) {
    const url = request.nextUrl.clone();
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
