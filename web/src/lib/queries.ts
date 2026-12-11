import { createServerClient } from "./supabase/server";
import { normalizeRuleRow } from "./rulesVersions";
import type { SessionContext } from "./types";

export type DashboardFilters = {
  dateFrom?: string;
  dateTo?: string;
  pilotOnly?: boolean;
  departmentId?: string;
  brokerId?: string;
  team?: string;
  platform?: string;
  session?: SessionContext;
};

/**
 * Load brokers visible to the current demo session / filters.
 */
export async function listBrokers(filters: DashboardFilters = {}) {
  const supabase = createServerClient();
  let q = supabase.from("brokers").select("*").order("broker_id");
  if (filters.pilotOnly) q = q.eq("pilot", true);
  if (filters.departmentId) q = q.eq("department_id", filters.departmentId);
  if (filters.brokerId) q = q.eq("broker_id", filters.brokerId);
  if (filters.team) q = q.eq("team", filters.team);

  const session = filters.session;
  if (session?.role === "broker" && session.brokerId) {
    q = q.eq("broker_id", session.brokerId);
  } else if (session?.role === "manager" && session.departmentId) {
    q = q.eq("department_id", session.departmentId);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Columns needed by KPI aggregate / export (avoid select * payload). */
const SCORE_DAILY_COLS =
  "broker_id, local_date, metric, post_type, platform, target, verified_count, in_window_count, pending_count, unavailable_count, rejected_count, shortfall, achieved, determinable";

/**
 * Load score_daily rows for the given brokers and date range (paginated).
 */
export async function listScores(
  brokerIds: string[],
  filters: DashboardFilters = {},
): Promise<import("./types").ScoreDaily[]> {
  if (brokerIds.length === 0) return [];
  const supabase = createServerClient();
  const pageSize = 1000;
  const rows: import("./types").ScoreDaily[] = [];

  // Chunk broker ids to stay within PostgREST URL/filter limits.
  for (let i = 0; i < brokerIds.length; i += 100) {
    const idChunk = brokerIds.slice(i, i + 100);
    let from = 0;
    for (;;) {
      let q = supabase
        .from("score_daily")
        .select(SCORE_DAILY_COLS)
        .in("broker_id", idChunk)
        .range(from, from + pageSize - 1);
      if (filters.dateFrom) q = q.gte("local_date", filters.dateFrom);
      if (filters.dateTo) q = q.lte("local_date", filters.dateTo);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const chunk = (data ?? []) as unknown as import("./types").ScoreDaily[];
      rows.push(...chunk);
      if (chunk.length < pageSize) break;
      from += pageSize;
    }
  }
  return rows;
}

export async function listRules(): Promise<import("./types").Rule[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("rules").select("*").order("rule_id");
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r) => ({
      rule_id: String(r.rule_id),
      metric: String(r.metric),
      post_type: (r.post_type as string | null) ?? null,
      min_per_day: Number(r.min_per_day ?? 0),
      window_start: (r.window_start as string | null) ?? null,
      window_end: (r.window_end as string | null) ?? null,
      scope: String(r.scope ?? "ALL_PLATFORMS"),
      platforms: Array.isArray(r.platforms)
        ? (r.platforms as string[])
        : ["Facebook", "TikTok", "YouTube", "Zalo"],
      aggregate: r.aggregate !== false,
      effective_from: String(r.effective_from ?? ""),
      note: (r.note as string | null) ?? null,
    }))
    // POST tổng = cộng 2 loại con — không còn rule post_type ALL.
    .filter(
      (r) => !(r.metric === "POST" && (r.post_type === "ALL" || !r.post_type)),
    );
}

/** List rules version snapshots, newest first. */
export async function listRulesVersions(): Promise<
  import("./types").RulesVersion[]
> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("rules_versions")
    .select("*")
    .order("version_no", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => ({
    id: Number(v.id),
    version_no: Number(v.version_no),
    created_at: String(v.created_at),
    actor_role: (v.actor_role as string | null) ?? null,
    source: v.source as import("./types").RulesVersionSource,
    summary: String(v.summary ?? ""),
    rules: Array.isArray(v.rules)
      ? (v.rules as Record<string, unknown>[]).map(normalizeRuleRow)
      : [],
  }));
}

export async function listDepartments() {
  const brokers = await listBrokers();
  const map = new Map<string, string>();
  for (const b of brokers) map.set(b.department_id, b.department_name);
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
}
