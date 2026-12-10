const DEFAULT_PLATFORMS = ["Facebook", "TikTok", "YouTube", "Zalo"];
const DEFAULT_METRICS = ["LIKE", "SHARE", "COMMENT", "POST"];

/** Cookie holding KPI / queue / UI filters (never shown in the address bar). */
export const SCOPE_COOKIE = "avi_scope";

/** Browser event when avi_scope is written — FilterBar / QueueFilters re-sync UI. */
export const SCOPE_CHANGE_EVENT = "avi:scope";

export type ScopeState = {
  pilot: boolean;
  dateFrom: string;
  dateTo: string;
  /** Period preset id when set: today | 7 | 30 | range. */
  period: string;
  filterDept: string;
  team: string;
  broker: string;
  platforms: string[];
  metrics: string[];
  /** Catalog tab: brokers | rules | … */
  tab: string;
  /** Records focus submission id. */
  focus: string;
  /** Queue-specific filters. */
  qStatus: string;
  qMetric: string;
  qWarn: string;
  qFrom: string;
  qTo: string;
  qFind: string;
};

export const DEFAULT_SCOPE: ScopeState = {
  pilot: true,
  dateFrom: "2026-12-07",
  dateTo: "2026-12-09",
  period: "",
  filterDept: "",
  team: "",
  broker: "",
  platforms: [...DEFAULT_PLATFORMS],
  metrics: [...DEFAULT_METRICS],
  tab: "",
  focus: "",
  qStatus: "",
  qMetric: "",
  qWarn: "",
  qFrom: "",
  qTo: "",
  qFind: "",
};

function blankScope(): ScopeState {
  return {
    ...DEFAULT_SCOPE,
    platforms: [...DEFAULT_PLATFORMS],
    metrics: [...DEFAULT_METRICS],
  };
}

function parseStringList(
  value: unknown,
  fallback: string[],
  normalize?: (s: string) => string,
): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const list = value
    .map((v) => (normalize ? normalize(String(v)) : String(v)))
    .filter(Boolean);
  return list.length ? list : [...fallback];
}

/**
 * Parse scope cookie JSON. Invalid / missing → defaults.
 */
export function parseScopeCookie(raw: string | undefined | null): ScopeState {
  if (!raw) return blankScope();
  try {
    const data = JSON.parse(raw) as Partial<ScopeState>;
    const platforms = parseStringList(data.platforms, DEFAULT_PLATFORMS);
    const metrics = parseStringList(data.metrics, DEFAULT_METRICS, (s) =>
      s.trim().toUpperCase(),
    ).filter((m) => DEFAULT_METRICS.includes(m));
    return {
      pilot: data.pilot !== false,
      dateFrom: data.dateFrom || DEFAULT_SCOPE.dateFrom,
      dateTo: data.dateTo || DEFAULT_SCOPE.dateTo,
      period: typeof data.period === "string" ? data.period : "",
      filterDept: data.filterDept || "",
      team: data.team || "",
      broker: data.broker || "",
      platforms,
      metrics: metrics.length ? metrics : [...DEFAULT_METRICS],
      tab: data.tab || "",
      focus: data.focus || "",
      qStatus: data.qStatus || "",
      qMetric: data.qMetric || "",
      qWarn: data.qWarn || "",
      qFrom: data.qFrom || "",
      qTo: data.qTo || "",
      qFind: data.qFind || "",
    };
  } catch {
    return blankScope();
  }
}

export function serializeScopeCookie(scope: ScopeState): string {
  return JSON.stringify(scope);
}

/**
 * Write scope cookie from the browser (path=/, SameSite=Lax).
 * Not httpOnly — FilterBar must read/write; identity stays in signed session.
 */
export function writeScopeCookieClient(scope: ScopeState) {
  const value = encodeURIComponent(serializeScopeCookie(scope));
  document.cookie = `${SCOPE_COOKIE}=${value}; path=/; max-age=2592000; SameSite=Lax`;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(SCOPE_CHANGE_EVENT, { detail: scope }),
    );
  }
}

export function readScopeCookieClient(): ScopeState {
  if (typeof document === "undefined") return blankScope();
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${SCOPE_COOKIE}=`));
  if (!match) return blankScope();
  return parseScopeCookie(
    decodeURIComponent(match.slice(SCOPE_COOKIE.length + 1)),
  );
}

/** Patch keys accepted from URL leftovers or filter UI. */
export type ScopePatch = Partial<{
  pilot: boolean | string | null;
  dateFrom: string | null;
  dateTo: string | null;
  period: string | null;
  filterDept: string | null;
  team: string | null;
  broker: string | null;
  platforms: string[] | string | null;
  metrics: string[] | string | null;
  tab: string | null;
  focus: string | null;
  qStatus: string | null;
  qMetric: string | null;
  qWarn: string | null;
  qFrom: string | null;
  qTo: string | null;
  qFind: string | null;
}>;

function asList(
  value: string[] | string | null | undefined,
  fallback: string[],
): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return [...fallback];
  if (Array.isArray(value)) {
    return value.length ? value : [...fallback];
  }
  const list = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : [...fallback];
}

/**
 * Merge a UI / URL leftover patch into a ScopeState.
 */
export function applyScopePatch(
  current: ScopeState,
  patch: ScopePatch,
): ScopeState {
  const next: ScopeState = {
    ...current,
    platforms: [...current.platforms],
    metrics: [...current.metrics],
  };

  if (patch.pilot !== undefined) {
    if (patch.pilot === null) next.pilot = true;
    else if (typeof patch.pilot === "boolean") next.pilot = patch.pilot;
    else next.pilot = patch.pilot === "1" || patch.pilot === "true";
  }
  if (patch.dateFrom !== undefined) {
    next.dateFrom = patch.dateFrom || DEFAULT_SCOPE.dateFrom;
  }
  if (patch.dateTo !== undefined) {
    next.dateTo = patch.dateTo || DEFAULT_SCOPE.dateTo;
  }
  if (patch.period !== undefined) next.period = patch.period || "";
  if (patch.filterDept !== undefined) next.filterDept = patch.filterDept || "";
  if (patch.team !== undefined) next.team = patch.team || "";
  if (patch.broker !== undefined) next.broker = patch.broker || "";
  if (patch.tab !== undefined) next.tab = patch.tab || "";
  if (patch.focus !== undefined) next.focus = patch.focus || "";
  if (patch.qStatus !== undefined) next.qStatus = patch.qStatus || "";
  if (patch.qMetric !== undefined) next.qMetric = patch.qMetric || "";
  if (patch.qWarn !== undefined) next.qWarn = patch.qWarn || "";
  if (patch.qFrom !== undefined) next.qFrom = patch.qFrom || "";
  if (patch.qTo !== undefined) next.qTo = patch.qTo || "";
  if (patch.qFind !== undefined) next.qFind = patch.qFind || "";

  const platforms = asList(patch.platforms, DEFAULT_PLATFORMS);
  if (platforms) next.platforms = platforms;
  const metrics = asList(patch.metrics, DEFAULT_METRICS)?.map((m) =>
    m.toUpperCase(),
  );
  if (metrics) {
    const allowed = metrics.filter((m) => DEFAULT_METRICS.includes(m));
    next.metrics = allowed.length ? allowed : [...DEFAULT_METRICS];
  }

  return next;
}

/** Write a merged patch from the browser, then return the new state. */
export function patchScopeCookieClient(patch: ScopePatch): ScopeState {
  const next = applyScopePatch(readScopeCookieClient(), patch);
  writeScopeCookieClient(next);
  return next;
}

/**
 * Reset scope filters to defaults (used when switching demo role).
 */
export function resetScopeCookieClient(overrides: ScopePatch = {}): ScopeState {
  const next = applyScopePatch(blankScope(), overrides);
  writeScopeCookieClient(next);
  return next;
}

/** Keys that used to live in the URL — stripped by SoftLink / middleware. */
export const LEGACY_SCOPE_URL_KEYS = [
  "pilot",
  "dateFrom",
  "dateTo",
  "period",
  "filterDept",
  "team",
  "broker",
  "platforms",
  "metrics",
  "tab",
  "focus",
  "qStatus",
  "qMetric",
  "qWarn",
  "qFrom",
  "qTo",
  "qFind",
] as const;

/** Identity keys that must never drive auth from the URL. */
export const LEGACY_SESSION_URL_KEYS = [
  "role",
  "brokerId",
  "departmentId",
] as const;

/**
 * Pull legacy query keys into a ScopePatch (and drop identity keys).
 * Returns pathname-only href + optional patch.
 */
export function absorbQueryIntoScope(href: string): {
  path: string;
  patch: ScopePatch | null;
} {
  try {
    const u = new URL(href, "http://local.invalid");
    const patch: ScopePatch = {};
    let touched = false;

    for (const key of LEGACY_SCOPE_URL_KEYS) {
      if (!u.searchParams.has(key)) continue;
      const value = u.searchParams.get(key);
      (patch as Record<string, string | null>)[key] = value;
      touched = true;
      u.searchParams.delete(key);
    }
    for (const key of LEGACY_SESSION_URL_KEYS) {
      u.searchParams.delete(key);
    }

    return {
      path: u.pathname,
      patch: touched ? patch : null,
    };
  } catch {
    return { path: href.split("?")[0] || href, patch: null };
  }
}
