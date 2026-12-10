const DEFAULT_PLATFORMS = ["Facebook", "TikTok", "YouTube", "Zalo"];

/** Cookie holding KPI scope filters (not shown in the address bar). */
export const SCOPE_COOKIE = "avi_scope";

export type ScopeState = {
  pilot: boolean;
  dateFrom: string;
  dateTo: string;
  filterDept: string;
  team: string;
  broker: string;
  platforms: string[];
};

export const DEFAULT_SCOPE: ScopeState = {
  pilot: true,
  dateFrom: "2026-12-07",
  dateTo: "2026-12-09",
  filterDept: "",
  team: "",
  broker: "",
  platforms: [...DEFAULT_PLATFORMS],
};

function blankScope(): ScopeState {
  return { ...DEFAULT_SCOPE, platforms: [...DEFAULT_PLATFORMS] };
}

/**
 * Parse scope cookie JSON. Invalid / missing → defaults.
 */
export function parseScopeCookie(raw: string | undefined | null): ScopeState {
  if (!raw) return blankScope();
  try {
    const data = JSON.parse(raw) as Partial<ScopeState>;
    const platforms = Array.isArray(data.platforms)
      ? data.platforms.filter(Boolean)
      : [...DEFAULT_PLATFORMS];
    return {
      pilot: data.pilot !== false,
      dateFrom: data.dateFrom || DEFAULT_SCOPE.dateFrom,
      dateTo: data.dateTo || DEFAULT_SCOPE.dateTo,
      filterDept: data.filterDept || "",
      team: data.team || "",
      broker: data.broker || "",
      platforms: platforms.length ? platforms : [...DEFAULT_PLATFORMS],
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
 * Not httpOnly — demo FilterBar must read/write; real auth uses server session.
 */
export function writeScopeCookieClient(scope: ScopeState) {
  const value = encodeURIComponent(serializeScopeCookie(scope));
  document.cookie = `${SCOPE_COOKIE}=${value}; path=/; max-age=2592000; SameSite=Lax`;
}

export function readScopeCookieClient(): ScopeState {
  if (typeof document === "undefined") return blankScope();
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${SCOPE_COOKIE}=`));
  if (!match) return blankScope();
  return parseScopeCookie(decodeURIComponent(match.slice(SCOPE_COOKIE.length + 1)));
}

/** Keys that used to live in the URL — stripped after migration to cookie. */
export const LEGACY_SCOPE_URL_KEYS = [
  "pilot",
  "dateFrom",
  "dateTo",
  "filterDept",
  "team",
  "broker",
  "platforms",
] as const;
