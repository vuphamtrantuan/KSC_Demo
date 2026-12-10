import type { SupabaseClient } from "@supabase/supabase-js";
import type { Rule, RulesVersionSource } from "./types";
import { ALL_PLATFORMS } from "./filters";

/** Normalize a DB/API rule row into Rule. */
export function normalizeRuleRow(r: Record<string, unknown>): Rule {
  return {
    rule_id: String(r.rule_id ?? ""),
    metric: String(r.metric ?? ""),
    post_type: (r.post_type as string | null) ?? null,
    min_per_day: Number(r.min_per_day ?? 0),
    window_start: (r.window_start as string | null) ?? null,
    window_end: (r.window_end as string | null) ?? null,
    scope: String(r.scope ?? "ALL_PLATFORMS"),
    platforms: Array.isArray(r.platforms)
      ? (r.platforms as string[])
      : [...ALL_PLATFORMS],
    aggregate: r.aggregate !== false,
    effective_from: String(r.effective_from ?? ""),
    note: (r.note as string | null) ?? null,
  };
}

/** Stable fingerprint to match a version snapshot against live rules. */
export function rulesFingerprint(rules: Rule[]): string {
  const norm = rules
    .filter(
      (r) =>
        !(r.metric === "POST" && (r.post_type === "ALL" || !r.post_type)),
    )
    .map((r) => ({
      rule_id: r.rule_id,
      metric: r.metric,
      post_type: r.post_type ?? null,
      min_per_day: Number(r.min_per_day) || 0,
      window_start: r.window_start || null,
      window_end: r.window_end || null,
      platforms: [...(r.platforms ?? ALL_PLATFORMS)].sort(),
      aggregate: r.aggregate !== false,
      effective_from: r.effective_from || "",
      note: r.note || null,
    }))
    .sort((a, b) => a.rule_id.localeCompare(b.rule_id));
  return JSON.stringify(norm);
}

/** Version id that matches the live rules set (prefer highest version_no). */
export function findActiveVersionId(
  versions: { id: number; version_no: number; rules: Rule[] }[],
  liveRules: Rule[],
): number | null {
  const liveFp = rulesFingerprint(liveRules);
  let best: { id: number; version_no: number } | null = null;
  for (const v of versions) {
    if (rulesFingerprint(v.rules) !== liveFp) continue;
    if (!best || v.version_no > best.version_no) {
      best = { id: v.id, version_no: v.version_no };
    }
  }
  return best?.id ?? null;
}

/**
 * Version label without per-rule lines. The full set is shown on row click.
 * "6 rules"
 */
export function summarizeRules(rules: Rule[]): string {
  return `${rules.length} rules`;
}

/**
 * List/header label. Older rows stored each rule after the count
 * ("5 rules · LIKE≥3 …"); drop that tail.
 */
export function versionListLabel(summary: string): string {
  const parts = summary
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean);
  const kept: string[] = [];
  for (const part of parts) {
    if (/≥/.test(part) || /^\+\d+$/.test(part)) break;
    kept.push(part);
  }
  return kept.join(" · ") || summary;
}

async function nextVersionNo(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from("rules_versions")
    .select("version_no")
    .order("version_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Number(data?.version_no ?? 0) + 1;
}

/** Load current live rules from `rules` table. */
export async function loadCurrentRules(
  supabase: SupabaseClient,
): Promise<Rule[]> {
  const { data, error } = await supabase
    .from("rules")
    .select("*")
    .order("rule_id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) =>
    normalizeRuleRow(r as Record<string, unknown>),
  );
}

/**
 * Persist a snapshot of the given rules set as a new version row.
 */
export async function createRulesVersion(
  supabase: SupabaseClient,
  input: {
    rules: Rule[];
    source: RulesVersionSource;
    summaryPrefix?: string;
    actorRole?: string;
  },
): Promise<{ id: number; version_no: number }> {
  const version_no = await nextVersionNo(supabase);
  const body = summarizeRules(input.rules);
  const summary = input.summaryPrefix
    ? `${input.summaryPrefix} · ${body}`
    : body;

  const { data, error } = await supabase
    .from("rules_versions")
    .insert({
      version_no,
      actor_role: input.actorRole ?? "executive",
      source: input.source,
      summary,
      rules: input.rules,
    })
    .select("id, version_no")
    .single();
  if (error) throw new Error(error.message);
  return {
    id: Number(data.id),
    version_no: Number(data.version_no),
  };
}

/**
 * Snapshot whatever is currently in `rules` before a write/restore.
 */
export async function snapshotCurrentRules(
  supabase: SupabaseClient,
  input: {
    source: RulesVersionSource;
    summaryPrefix?: string;
    actorRole?: string;
  },
): Promise<{ id: number; version_no: number; rules: Rule[] } | null> {
  const rules = await loadCurrentRules(supabase);
  if (rules.length === 0) return null;
  const created = await createRulesVersion(supabase, {
    rules,
    source: input.source,
    summaryPrefix: input.summaryPrefix,
    actorRole: input.actorRole,
  });
  return { ...created, rules };
}

/** Replace live `rules` with a copy of the given snapshot. */
export async function replaceLiveRules(
  supabase: SupabaseClient,
  rules: Rule[],
): Promise<void> {
  if (rules.length === 0) {
    throw new Error("Cần giữ ít nhất 1 quy định");
  }

  const { data: existing, error: listError } = await supabase
    .from("rules")
    .select("rule_id");
  if (listError) throw new Error(listError.message);

  const keep = new Set(rules.map((r) => r.rule_id));
  for (const row of existing ?? []) {
    const id = String(row.rule_id);
    if (keep.has(id)) continue;
    const { error } = await supabase.from("rules").delete().eq("rule_id", id);
    if (error) throw new Error(error.message);
  }

  for (const rule of rules) {
    const platforms = (
      Array.isArray(rule.platforms) ? rule.platforms : []
    ).filter((p) => ALL_PLATFORMS.includes(p));
    const safePlatforms = platforms.length > 0 ? platforms : [...ALL_PLATFORMS];
    const aggregate =
      safePlatforms.length <= 1 ? true : rule.aggregate !== false;
    const row = {
      rule_id: rule.rule_id,
      metric: rule.metric,
      post_type: rule.post_type || null,
      min_per_day: Number(rule.min_per_day) || 0,
      window_start: rule.window_start || null,
      window_end: rule.window_end || null,
      scope: rule.scope || "ALL_PLATFORMS",
      platforms: safePlatforms,
      aggregate,
      effective_from: rule.effective_from || "2026-12-07",
      note: rule.note || null,
    };

    const { data: found } = await supabase
      .from("rules")
      .select("rule_id")
      .eq("rule_id", rule.rule_id)
      .maybeSingle();

    if (found) {
      const { error } = await supabase
        .from("rules")
        .update({
          metric: row.metric,
          post_type: row.post_type,
          min_per_day: row.min_per_day,
          window_start: row.window_start,
          window_end: row.window_end,
          note: row.note,
          platforms: row.platforms,
          aggregate: row.aggregate,
          scope: row.scope,
          effective_from: row.effective_from,
        })
        .eq("rule_id", rule.rule_id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("rules").insert(row);
      if (error) throw new Error(error.message);
    }
  }
}
