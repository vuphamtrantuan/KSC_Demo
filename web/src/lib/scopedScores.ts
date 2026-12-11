import { ALL_PLATFORMS, type AppFilters } from "./filters";
import { listScores } from "./queries";
import { createServerClient } from "./supabase/server";
import { fetchByBrokerChunks } from "./pagedQuery";
import { computeScores } from "./scoring";
import { timed } from "./dbTiming";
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
    return timed("listScores", () => listScores(brokerIds, filters));
  }

  return timed("getScopedScores.platformSubset", async () => {
    const supabase = createServerClient();
    const platforms = filters.platforms;

    const [interactions, posts, rulesRes, accountsRes, companyPostsRes] =
      await Promise.all([
        fetchByBrokerChunks<{
          event_id: string;
          broker_id: string;
          account_id: string;
          platform: string;
          company_post_id: string | null;
          action: string;
          occurred_at: string;
          evidence_status: string;
          local_date: string;
        }>(
          supabase,
          "interaction_events",
          "event_id, broker_id, account_id, platform, company_post_id, action, occurred_at, evidence_status, local_date",
          brokerIds,
          (q) =>
            q
              .in("platform", platforms)
              .gte("local_date", filters.dateFrom)
              .lte("local_date", filters.dateTo),
        ),
        fetchByBrokerChunks<{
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
        }>(
          supabase,
          "post_events",
          "post_id, broker_id, account_id, platform, occurred_at, post_type, company_post_id, canonical_post_id, evidence_status, local_date",
          brokerIds,
          (q) =>
            q
              .in("platform", platforms)
              .gte("local_date", filters.dateFrom)
              .lte("local_date", filters.dateTo),
        ),
        supabase.from("rules").select("*"),
        supabase.from("accounts").select("account_id, broker_id"),
        supabase.from("company_posts").select("company_post_id"),
      ]);

    if (rulesRes.error) throw new Error(rulesRes.error.message);
    if (accountsRes.error) throw new Error(accountsRes.error.message);
    if (companyPostsRes.error) throw new Error(companyPostsRes.error.message);

    const dates = Array.from(
      new Set([
        ...interactions.map((x) => x.local_date),
        ...posts.map((x) => x.local_date),
      ]),
    ).sort();

    if (dates.length === 0) {
      const from = new Date(filters.dateFrom);
      const to = new Date(filters.dateTo);
      for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
        dates.push(d.toISOString().slice(0, 10));
      }
    }

    return computeScores({
      brokerIds,
      dates,
      rules: (rulesRes.data ?? []) as Rule[],
      accounts: accountsRes.data ?? [],
      companyPosts: companyPostsRes.data ?? [],
      interactions,
      posts,
    });
  });
}
