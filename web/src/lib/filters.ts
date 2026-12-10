import type { ScopeState } from "./scopeCookie";
import type { DemoRole, SessionContext } from "./types";

export type AppFilters = {
  role: DemoRole;
  brokerId: string;
  departmentId: string;
  pilotOnly: boolean;
  dateFrom: string;
  dateTo: string;
  period?: string;
  filterDept?: string;
  filterBroker?: string;
  team?: string;
  platforms: string[];
  /** Primary KPI metrics to show/filter (LIKE/SHARE/COMMENT/POST). */
  metrics: string[];
  tab?: string;
  focus?: string;
  session: SessionContext;
};

const ALL_PLATFORMS = ["Facebook", "TikTok", "YouTube", "Zalo"];
const ALL_METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;

/**
 * Parse metrics CSV; empty / invalid → all metrics.
 */
export function parseMetricsParam(raw: string | null | undefined): string[] {
  if (!raw) return [...ALL_METRICS];
  const wanted = new Set(
    raw
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );
  const list = ALL_METRICS.filter((m) => wanted.has(m));
  return list.length ? [...list] : [...ALL_METRICS];
}

/**
 * Build AppFilters from signed demo session + scope cookie.
 * Identity never comes from the URL.
 */
export function buildAppFilters(
  session: SessionContext,
  scope: ScopeState,
): AppFilters {
  const role = session.role;
  const brokerId = session.brokerId || "MG001";
  const departmentId = session.departmentId || "PKD01";

  let filterDept = scope.filterDept || undefined;
  let filterBroker = scope.broker || undefined;
  let team = scope.team || undefined;

  if (role === "broker") {
    filterDept = undefined;
    filterBroker = undefined;
    team = undefined;
  } else if (role === "manager") {
    filterDept = departmentId;
  }

  return {
    role,
    brokerId,
    departmentId,
    pilotOnly: scope.pilot,
    dateFrom: scope.dateFrom,
    dateTo: scope.dateTo,
    period: scope.period || undefined,
    filterDept,
    filterBroker,
    team,
    platforms: scope.platforms.length
      ? [...scope.platforms]
      : [...ALL_PLATFORMS],
    metrics: scope.metrics.length ? [...scope.metrics] : [...ALL_METRICS],
    tab: scope.tab || undefined,
    focus: scope.focus || undefined,
    session: {
      role,
      brokerId,
      departmentId,
    },
  };
}

/**
 * @deprecated Prefer buildAppFilters(session, scope). Kept for agent tools that
 * still receive a synthetic query string built from cookies.
 */
export function parseAppFilters(sp: URLSearchParams): AppFilters {
  const role = (sp.get("role") as DemoRole) || "executive";
  const platformsRaw = sp.get("platforms");
  const platforms = platformsRaw
    ? platformsRaw.split(",").filter(Boolean)
    : [...ALL_PLATFORMS];
  const metrics = parseMetricsParam(sp.get("metrics"));
  const brokerId = sp.get("brokerId") || "MG001";
  const departmentId = sp.get("departmentId") || "PKD01";

  return {
    role,
    brokerId,
    departmentId,
    pilotOnly: (sp.get("pilot") ?? "1") === "1",
    dateFrom: sp.get("dateFrom") ?? "2026-12-07",
    dateTo: sp.get("dateTo") ?? "2026-12-09",
    period: sp.get("period") || undefined,
    filterDept: sp.get("filterDept") || undefined,
    filterBroker: sp.get("broker") || undefined,
    team: sp.get("team") || undefined,
    platforms,
    metrics,
    tab: sp.get("tab") || undefined,
    focus: sp.get("focus") || undefined,
    session: {
      role,
      brokerId,
      departmentId,
    },
  };
}

/**
 * Serialize AppFilters to a query string for agent tool compatibility only.
 * Never put this on the browser address bar.
 */
export function filtersToAgentQuery(filters: AppFilters): string {
  const sp = new URLSearchParams();
  sp.set("role", filters.role);
  if (filters.brokerId) sp.set("brokerId", filters.brokerId);
  if (filters.departmentId) sp.set("departmentId", filters.departmentId);
  sp.set("pilot", filters.pilotOnly ? "1" : "0");
  sp.set("dateFrom", filters.dateFrom);
  sp.set("dateTo", filters.dateTo);
  if (filters.period) sp.set("period", filters.period);
  if (filters.filterDept) sp.set("filterDept", filters.filterDept);
  if (filters.filterBroker) sp.set("broker", filters.filterBroker);
  if (filters.team) sp.set("team", filters.team);
  if (filters.platforms.length) sp.set("platforms", filters.platforms.join(","));
  if (filters.metrics.length) sp.set("metrics", filters.metrics.join(","));
  if (filters.tab) sp.set("tab", filters.tab);
  if (filters.focus) sp.set("focus", filters.focus);
  return sp.toString();
}

/**
 * Build an in-app href. SoftLink absorbs query keys into avi_scope and navigates
 * path-only — the address bar never keeps these params (middleware strips too).
 * Current `sp` is ignored; only `patch` is encoded for the click handler.
 */
export function withFilters(
  href: string,
  _sp?: URLSearchParams | string | null,
  patch: Record<string, string | undefined | null> = {},
): string {
  const path = href.split("?")[0] || href;
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(patch)) {
    // undefined = leave unchanged; null/"" = explicit clear (SoftLink absorb).
    if (v === undefined) continue;
    next.set(k, v ?? "");
  }
  const q = next.toString();
  return q ? `${path}?${q}` : path;
}

/**
 * Path-only session nav (scope reset is done by role switch / entry helpers).
 */
export function withSession(
  href: string,
  _sp?: URLSearchParams | string | null,
  patch: Record<string, string | undefined | null> = {},
): string {
  return withFilters(href, undefined, patch);
}

/** @deprecated Identity is cookie-only. */
export const SESSION_PARAM_KEYS = [
  "role",
  "brokerId",
  "departmentId",
] as const;

export { ALL_PLATFORMS, ALL_METRICS };
