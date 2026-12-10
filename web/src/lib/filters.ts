import type { DemoRole, SessionContext } from "./types";

export type AppFilters = {
  role: DemoRole;
  brokerId: string;
  departmentId: string;
  pilotOnly: boolean;
  dateFrom: string;
  dateTo: string;
  filterDept?: string;
  filterBroker?: string;
  team?: string;
  platforms: string[];
  /** Primary KPI metrics to show/filter (LIKE/SHARE/COMMENT/POST). */
  metrics: string[];
  session: SessionContext;
};

const ALL_PLATFORMS = ["Facebook", "TikTok", "YouTube", "Zalo"];
const ALL_METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;

/**
 * Parse metrics CSV from URL; empty / invalid → all metrics.
 */
export function parseMetricsParam(raw: string | null): string[] {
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
 * Parse shared filter/session state from URL search params.
 */
export function parseAppFilters(
  sp: URLSearchParams,
): AppFilters {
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
    filterDept: sp.get("filterDept") || undefined,
    filterBroker: sp.get("broker") || undefined,
    team: sp.get("team") || undefined,
    platforms,
    metrics,
    session: {
      role,
      brokerId,
      departmentId,
    },
  };
}

export function filtersToQuery(
  current: URLSearchParams | string | undefined | null,
  patch: Record<string, string | undefined | null> = {},
): string {
  const sp = new URLSearchParams(
    typeof current === "string"
      ? current
      : current
        ? current.toString()
        : "",
  );
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === "") sp.delete(k);
    else sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function withFilters(
  href: string,
  sp: URLSearchParams,
  patch: Record<string, string | undefined | null> = {},
): string {
  const q = filtersToQuery(sp, patch);
  return `${href}${q}`;
}

/** Identity params kept across screens (simulated session). */
export const SESSION_PARAM_KEYS = [
  "role",
  "brokerId",
  "departmentId",
] as const;

const DEFAULT_PILOT = "1";
const DEFAULT_DATE_FROM = "2026-12-07";
const DEFAULT_DATE_TO = "2026-12-09";

/**
 * Build a nav href that resets scope filters (Phòng/Team/NV/platforms/dates).
 * Keeps only session identity + default period/pilot.
 */
export function withSession(
  href: string,
  sp: URLSearchParams,
  patch: Record<string, string | undefined | null> = {},
): string {
  const next = new URLSearchParams();
  for (const key of SESSION_PARAM_KEYS) {
    const v = sp.get(key);
    if (v) next.set(key, v);
  }
  next.set("pilot", DEFAULT_PILOT);
  next.set("dateFrom", DEFAULT_DATE_FROM);
  next.set("dateTo", DEFAULT_DATE_TO);

  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === "") next.delete(k);
    else next.set(k, v);
  }

  const q = next.toString();
  return q ? `${href}?${q}` : href;
}

export { ALL_PLATFORMS, ALL_METRICS };
