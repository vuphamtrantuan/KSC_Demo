import { createServerClient } from "./supabase/server";
import { fetchAll } from "./fetchAll";
import { computeScores } from "./scoring";
import type { Rule } from "./types";

/**
 * Rebuild score_daily from current rules + activity tables.
 */
export async function recomputeScores() {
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
      fetchAll<{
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
      ),
      fetchAll<{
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
      ),
    ]);

  const dates = Array.from(
    new Set([
      ...interactions.map((x) => x.local_date),
      ...posts.map((x) => x.local_date),
    ]),
  ).sort();

  const rows = computeScores({
    brokerIds: brokers.map((b) => b.broker_id),
    dates,
    rules,
    accounts,
    companyPosts,
    interactions,
    posts,
  });

  await supabase.from("score_daily").delete().gte("id", 0);

  const chunkSize = 500;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from("score_daily").insert(chunk);
    if (error) throw new Error(error.message);
  }

  await supabase.from("audit_log").insert({
    actor_role: "system",
    action: "RECOMPUTE_SCORES",
    entity_type: "score_daily",
    entity_id: null,
    detail: { rows: rows.length, dates },
  });

  return { rows: rows.length, dates };
}
