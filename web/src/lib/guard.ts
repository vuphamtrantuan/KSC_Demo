import { redirect } from "next/navigation";
import { canAccess, homeForRole, type ScreenId } from "./access";
import { getDemoSession } from "./demoSession";
import { buildAppFilters, type AppFilters } from "./filters";
import { getScopeCookie } from "./scopeCookie.server";

/**
 * Enforce demo RBAC from signed session cookie (never from URL).
 * Redirects unauthenticated users home; unauthorized roles to their home screen.
 */
export async function requireScreen(screen: ScreenId): Promise<AppFilters> {
  const session = await getDemoSession();
  if (!session) {
    redirect("/");
  }
  if (!canAccess(session.role, screen)) {
    redirect(homeForRole(session.role));
  }
  const scope = await getScopeCookie();
  return buildAppFilters(session, scope);
}
