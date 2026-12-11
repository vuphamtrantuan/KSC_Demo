import { createServerClient } from "./supabase/server";
import { fetchAll } from "./fetchAll";
import { fetchByBrokerChunks } from "./pagedQuery";
import { computeScores } from "./scoring";
import { timed } from "./dbTiming";
import type { Rule } from "./types";

type InteractionRow = {
  event_id: string;
  broker_id: string;
  account_id: string;
  platform: string;
  company_post_id: string | null;
  action: string;
  occurred_at: string;
  evidence_status: string;
  local_date: string;
};

type PostRow = {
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
};

const INTERACTION_COLS =
  "event_id, broker_id, account_id, platform, company_post_id, action, occurred_at, evidence_status, local_date";
const POST_COLS =
  "post_id, broker_id, account_id, platform, occurred_at, post_type, company_post_id, canonical_post_id, evidence_status, local_date";

/** Clear score_daily for a broker × date scope (orphan-safe before rewrite). */
async function clearScoreScope(scope: {
  brokerIds: string[];
  dates: string[];
}) {
  if (scope.brokerIds.length === 0 || scope.dates.length === 0) return;
  const supabase = createServerClient();
  for (let i = 0; i < scope.brokerIds.length; i += 80) {
    const idChunk = scope.brokerIds.slice(i, i + 80);
    const { error } = await supabase
      .from("score_daily")
      .delete()
      .in("broker_id", idChunk)
      .in("local_date", scope.dates);
    if (error) throw new Error(error.message);
  }
}

/** Insert/upsert score rows on the natural unique key. */
async function upsertScoreRows(rows: ReturnType<typeof computeScores>) {
  if (rows.length === 0) return;
  const supabase = createServerClient();
  const chunkSize = 500;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from("score_daily").upsert(chunk, {
      onConflict: "broker_id,local_date,metric,post_type,platform",
    });
    if (error) throw new Error(error.message);
  }
}

/**
 * Rebuild score_daily for a broker × date scope only (evidence write path).
 * Avoids fetchAll + wipe of the entire table.
 */
export async function recomputeScoresForScope(input: {
  brokerIds: string[];
  dates: string[];
}): Promise<{ rows: number; dates: string[]; brokers: number }> {
  return timed("recomputeScoresForScope", async () => {
    const brokerIds = Array.from(new Set(input.brokerIds.filter(Boolean)));
    const dates = Array.from(new Set(input.dates.filter(Boolean))).sort();
    if (brokerIds.length === 0 || dates.length === 0) {
      return { rows: 0, dates, brokers: brokerIds.length };
    }

    const supabase = createServerClient();
    const dateFrom = dates[0]!;
    const dateTo = dates[dates.length - 1]!;

    const [rules, accounts, companyPosts, interactions, posts] =
      await Promise.all([
        fetchAll<Rule>(supabase, "rules", "*"),
        fetchByBrokerChunks<{ account_id: string; broker_id: string }>(
          supabase,
          "accounts",
          "account_id, broker_id",
          brokerIds,
          (q) => q,
        ),
        fetchAll<{ company_post_id: string }>(
          supabase,
          "company_posts",
          "company_post_id",
        ),
        fetchByBrokerChunks<InteractionRow>(
          supabase,
          "interaction_events",
          INTERACTION_COLS,
          brokerIds,
          (q) => q.gte("local_date", dateFrom).lte("local_date", dateTo),
        ),
        fetchByBrokerChunks<PostRow>(
          supabase,
          "post_events",
          POST_COLS,
          brokerIds,
          (q) => q.gte("local_date", dateFrom).lte("local_date", dateTo),
        ),
      ]);

    const rows = computeScores({
      brokerIds,
      dates,
      rules,
      accounts,
      companyPosts,
      interactions,
      posts,
    });

    await clearScoreScope({ brokerIds, dates });
    await upsertScoreRows(rows);

    await supabase.from("audit_log").insert({
      actor_role: "system",
      action: "RECOMPUTE_SCORES_SCOPE",
      entity_type: "score_daily",
      entity_id: null,
      detail: {
        rows: rows.length,
        dates,
        brokers: brokerIds,
      },
    });

    return { rows: rows.length, dates, brokers: brokerIds.length };
  });
}

/**
 * Full rebuild of score_daily from current rules + activity tables.
 * Keep for `/api/recompute`, rules restore, and fixture reset — not evidence writes.
 */
export async function recomputeScores() {
  return timed("recomputeScores", async () => {
    const supabase = createServerClient();

    const [brokers, rules, accounts, companyPosts, interactions, posts] =
      await Promise.all([
        fetchAll<{ broker_id: string }>(supabase, "brokers", "broker_id"),
        fetchAll<Rule>(supabase, "rules", "*"),
        fetchAll<{ account_id: string; broker_id: string }>(
          supabase,
          "accounts",
          "account_id, broker_id",
        ),
        fetchAll<{ company_post_id: string }>(
          supabase,
          "company_posts",
          "company_post_id",
        ),
        fetchAll<InteractionRow>(
          supabase,
          "interaction_events",
          INTERACTION_COLS,
        ),
        fetchAll<PostRow>(supabase, "post_events", POST_COLS),
      ]);

    const brokerIds = brokers.map((b) => b.broker_id);
    const dates = Array.from(
      new Set([
        ...interactions.map((x) => x.local_date),
        ...posts.map((x) => x.local_date),
      ]),
    ).sort();

    const rows = computeScores({
      brokerIds,
      dates,
      rules,
      accounts,
      companyPosts,
      interactions,
      posts,
    });

    // Full rebuild: wipe then upsert (upsert alone cannot remove obsolete keys).
    await supabase.from("score_daily").delete().gte("id", 0);
    await upsertScoreRows(rows);

    await supabase.from("audit_log").insert({
      actor_role: "system",
      action: "RECOMPUTE_SCORES",
      entity_type: "score_daily",
      entity_id: null,
      detail: { rows: rows.length, dates },
    });

    return { rows: rows.length, dates };
  });
}
