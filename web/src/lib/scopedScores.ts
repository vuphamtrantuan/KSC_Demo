import { ALL_PLATFORMS, type AppFilters } from "./filters";
import { listScores } from "./queries";
import { createServerClient } from "./supabase/server";
import { computeScores } from "./scoring";
import type { Rule, ScoreDaily } from "./types";

/**
 * Return score rows for dashboards.
 * - All platforms: use precomputed score_daily (fast).
 * - Subset of platforms: recompute from raw events filtered by platform.
 */
export async function getScopedScores(
  brokerIds: string[],
  filters: AppFilters,
): Promise<ScoreDaily[]> {
  if (brokerIds.length === 0) return [];

  const allSelected =
    filters.platforms.length === 0 ||
    filters.platforms.length >= ALL_PLATFORMS.length ||
    ALL_PLATFORMS.every((p) => filters.platforms.includes(p));

  if (allSelected) {
    return (await listScores(brokerIds, filters)) as ScoreDaily[];
  }

  const supabase = createServerClient();
  const platforms = filters.platforms;

  // Chunk broker ids for .in()
  const interactions: {
    event_id: string;
    broker_id: string;
    account_id: string;
    platform: string;
    company_post_id: string | null;
    action: string;
    occurred_at: string;
    evidence_status: string;
    local_date: string;
  }[] = [];
  const posts: {
    post_id: string;
    broker_id: string;
    account_id: string;
    platform: string;
    occurred_at: string;
    post_type: string;
    company_post_id: string | null;
    canonical_post_id: string;
    evidence_status: string;
    local_date: string;
  }[] = [];

  for (let i = 0; i < brokerIds.length; i += 80) {
    const chunk = brokerIds.slice(i, i + 80);
    const [iRes, pRes] = await Promise.all([
      supabase
        .from("interaction_events")
        .select(
          "event_id, broker_id, account_id, platform, company_post_id, action, occurred_at, evidence_status, local_date",
        )
        .in("broker_id", chunk)
        .in("platform", platforms)
        .gte("local_date", filters.dateFrom)
        .lte("local_date", filters.dateTo),
      supabase
        .from("post_events")
        .select(
          "post_id, broker_id, account_id, platform, occurred_at, post_type, company_post_id, canonical_post_id, evidence_status, local_date",
        )
        .in("broker_id", chunk)
        .in("platform", platforms)
        .gte("local_date", filters.dateFrom)
        .lte("local_date", filters.dateTo),
    ]);
    if (iRes.error) throw new Error(iRes.error.message);
    if (pRes.error) throw new Error(pRes.error.message);
    interactions.push(...(iRes.data ?? []));
    posts.push(...(pRes.data ?? []));
  }

  const [{ data: rules }, { data: accounts }, { data: companyPosts }] =
    await Promise.all([
      supabase.from("rules").select("*"),
      supabase.from("accounts").select("account_id, broker_id"),
      supabase.from("company_posts").select("company_post_id"),
    ]);

  const dates = Array.from(
    new Set([
      ...interactions.map((x) => x.local_date),
      ...posts.map((x) => x.local_date),
    ]),
  ).sort();

  // Keep period dates even if empty for a broker-day
  if (dates.length === 0) {
    // still produce zero rows for the filter period day list
    const from = new Date(filters.dateFrom);
    const to = new Date(filters.dateTo);
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      dates.push(d.toISOString().slice(0, 10));
    }
  }

  return computeScores({
    brokerIds,
    dates,
    rules: (rules ?? []) as Rule[],
    accounts: accounts ?? [],
    companyPosts: companyPosts ?? [],
    interactions,
    posts,
  });
}
