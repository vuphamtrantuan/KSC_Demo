import { cookies } from "next/headers";
import { SCOPE_COOKIE, parseScopeCookie, type ScopeState } from "./scopeCookie";

/** Read scope from request cookies (App Router — Server Components / Route Handlers only). */
export async function getScopeCookie(): Promise<ScopeState> {
  const jar = await cookies();
  return parseScopeCookie(jar.get(SCOPE_COOKIE)?.value);
}
