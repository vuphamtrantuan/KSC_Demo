import { redirect } from "next/navigation";
import { canAccess, homeForRole, type ScreenId } from "./access";
import { parseAppFilters } from "./filters";
import type { DemoRole } from "./types";

/**
 * Enforce simulated RBAC; redirect unauthorized roles to their home screen.
 */
export function requireScreen(sp: URLSearchParams, screen: ScreenId) {
  const filters = parseAppFilters(sp);
  const role = filters.role as DemoRole;
  if (!canAccess(role, screen)) {
    redirect(`${homeForRole(role)}?${sp.toString()}`);
  }
  return filters;
}
