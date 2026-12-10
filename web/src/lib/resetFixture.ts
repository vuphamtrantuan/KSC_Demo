import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assessSubmission,
  type CompanyPostRef,
  type EvidenceSubmissionInput,
  type ExistingPostRef,
  type UrlLookupRow,
  type VerificationActionRow,
  type VerificationPostRow,
  type WindowRule,
} from "./evidenceAssess";
import { createServerClient } from "./supabase/server";
import { recomputeScores } from "./recompute";
import {
  createRulesVersion,
  normalizeRuleRow,
  replaceLiveRules,
} from "./rulesVersions";

function dataPath(name: string) {
  return path.join(process.cwd(), "data", `${name}.json`);
}

function load<T>(name: string): T[] {
  const file = dataPath(name);
  if (!fs.existsSync(file)) {
    throw new Error(`Thiếu fixture ${file}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as T[];
}

function bool01(v: unknown) {
  return v === 1 || v === true || v === "1";
}

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

function strOrNull(v: unknown): string | null {
  const text = str(v).trim();
  return text ? text : null;
}

/** Fixture row → assessor input. submitted_at stays the activity timestamp. */
function toEvidenceInput(s: Record<string, unknown>): EvidenceSubmissionInput {
  return {
    submission_id: str(s.submission_id),
    broker_id: str(s.broker_id),
    account_claim: strOrNull(s.account_claim),
    platform: str(s.platform),
    metric: str(s.metric),
    post_type_claim: strOrNull(s.post_type_claim),
    company_post_id: strOrNull(s.company_post_id),
    submitted_url: strOrNull(s.submitted_url),
    image_file: strOrNull(s.image_file),
    submitted_at: str(s.submitted_at),
    task_date:
      typeof s.task_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.task_date)
        ? s.task_date
        : null,
    status: "PENDING",
  };
}

function localDateFromIso(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

async function wipeTable(
  supabase: SupabaseClient,
  table: string,
  filter: { column: string; op: "gte" | "neq"; value: string | number },
) {
  let q = supabase.from(table).delete();
  q =
    filter.op === "gte"
      ? q.gte(filter.column, filter.value)
      : q.neq(filter.column, filter.value as string);
  const { error } = await q;
  if (error) throw new Error(`Xóa ${table}: ${error.message}`);
}

/**
 * FK-safe wipe. Errors are thrown so callers never pretend wipe succeeded.
 */
async function clearAll(supabase: SupabaseClient) {
  await wipeTable(supabase, "score_daily", { column: "id", op: "gte", value: 0 });
  await wipeTable(supabase, "audit_log", { column: "id", op: "gte", value: 0 });
  await wipeTable(supabase, "rules_versions", {
    column: "id",
    op: "gte",
    value: 0,
  });
  await wipeTable(supabase, "evidence_submissions", {
    column: "submission_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "interaction_events", {
    column: "event_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "post_events", {
    column: "post_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "verification_actions", {
    column: "action_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "verification_posts", {
    column: "canonical_post_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "verification_company_posts", {
    column: "company_post_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "url_lookup", {
    column: "lookup_url",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "accounts", {
    column: "account_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "company_posts", {
    column: "company_post_id",
    op: "neq",
    value: "",
  });
  await wipeTable(supabase, "rules", { column: "rule_id", op: "neq", value: "" });
  await wipeTable(supabase, "brokers", {
    column: "broker_id",
    op: "neq",
    value: "",
  });
}

async function upsert(
  supabase: SupabaseClient,
  table: string,
  rows: Record<string, unknown>[],
  chunkSize = 200,
) {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from(table).upsert(chunk);
    if (error) throw new Error(`${table} @${i}/${rows.length}: ${error.message}`);
  }
}

/** Preload every fixture before touching the DB. */
function loadAllFixtures() {
  return {
    rules: load<Record<string, unknown>>("rules"),
    brokers: load<Record<string, unknown>>("brokers"),
    accounts: load<Record<string, unknown>>("accounts"),
    companyPosts: load<Record<string, unknown>>("company_posts"),
    interactions: load<Record<string, unknown>>("interactions"),
    posts: load<Record<string, unknown>>("posts"),
    urlLookup: load<Record<string, unknown>>("url_lookup"),
    verificationPosts: load<Record<string, unknown>>("verification_posts"),
    verificationActions: load<Record<string, unknown>>("verification_actions"),
    verificationCompanyPosts: load<Record<string, unknown>>(
      "verification_company_posts",
    ),
    evidence: load<Record<string, unknown>>("evidence_submissions"),
  };
}

type Fixtures = ReturnType<typeof loadAllFixtures>;

/** Sheet interaction rows → DB shape (keeps evidence_status from fixture). */
function fixtureInteractionRows(fixtures: Fixtures) {
  return fixtures.interactions.map((e) => ({
    event_id: e.event_id,
    broker_id: e.broker_id,
    account_id: e.account_id,
    platform: e.platform,
    company_post_id: e.company_post_id,
    action: e.action,
    occurred_at: e.timestamp,
    evidence_status: e.evidence_status,
    source: e.source,
    evidence_url: e.evidence_url,
    local_date: localDateFromIso(String(e.timestamp)),
    is_duplicate: false,
    invalid_reason: null,
  }));
}

/** Sheet post rows → DB shape (keeps evidence_status from fixture). */
function fixturePostRows(fixtures: Fixtures) {
  return fixtures.posts.map((p) => ({
    post_id: p.post_id,
    broker_id: p.broker_id,
    account_id: p.account_id,
    platform: p.platform,
    occurred_at: p.timestamp,
    post_type: p.post_type,
    company_post_id: p.company_post_id,
    post_url: p.post_url,
    canonical_post_id: p.post_id,
    evidence_status: p.evidence_status,
    source: p.source,
    caption_sample: p.caption_sample,
    local_date: localDateFromIso(String(p.timestamp)),
    in_window: null,
    is_duplicate: false,
    invalid_reason: null,
  }));
}

/**
 * Demo rows are marked by id, not by a second copy of the fixture:
 * submissions outside evidence_submissions.json, and activity EV- / PV-.
 * Re-upsert sheet interactions/posts so PENDING / VERIFIED / … match fixture.
 */
async function restoreDemoOverlay(supabase: SupabaseClient, fixtures: Fixtures) {
  const fixtureIds = fixtures.evidence.map((s) => str(s.submission_id));
  const idList = `(${fixtureIds.map((id) => `"${id}"`).join(",")})`;

  const events = await supabase
    .from("interaction_events")
    .delete({ count: "exact" })
    .like("event_id", "EV-%");
  if (events.error) throw new Error(`Xóa EV: ${events.error.message}`);

  const posts = await supabase
    .from("post_events")
    .delete({ count: "exact" })
    .like("post_id", "PV-%");
  if (posts.error) throw new Error(`Xóa PV: ${posts.error.message}`);

  const extra = await supabase
    .from("evidence_submissions")
    .delete({ count: "exact" })
    .not("submission_id", "in", idList);
  if (extra.error) throw new Error(`Xóa hồ sơ mới: ${extra.error.message}`);

  await upsert(supabase, "interaction_events", fixtureInteractionRows(fixtures));
  await upsert(supabase, "post_events", fixturePostRows(fixtures));
  await upsert(supabase, "evidence_submissions", fixtureEvidenceRows(fixtures));
  const seededRules = fixtureRuleRows(fixtures);
  await replaceLiveRules(
    supabase,
    seededRules.map((r) => normalizeRuleRow(r)),
  );
  await wipeTable(supabase, "rules_versions", {
    column: "id",
    op: "gte",
    value: 0,
  });
  await createRulesVersion(supabase, {
    rules: seededRules.map((r) => normalizeRuleRow(r)),
    source: "seed",
    summaryPrefix: "Đang áp dụng · Seed",
    actorRole: "executive",
  });

  await wipeTable(supabase, "audit_log", { column: "id", op: "gte", value: 0 });
  const scores = await recomputeScores();
  await supabase.from("audit_log").insert({
    actor_role: "executive",
    action: "RESTORE_FIXTURE_OVERLAY",
    entity_type: "system",
    entity_id: null,
    detail: {
      removed_submissions: extra.count ?? 0,
      removed_events: (events.count ?? 0) + (posts.count ?? 0),
      score_rows: scores.rows,
    },
  });

  return {
    mode: "overlay" as const,
    brokers: fixtures.brokers.length,
    accounts: fixtures.accounts.length,
    interactions: fixtures.interactions.length,
    posts: fixtures.posts.length,
    evidence: fixtures.evidence.length,
    removedSubmissions: extra.count ?? 0,
    removedEvents: (events.count ?? 0) + (posts.count ?? 0),
    scoreRows: scores.rows,
    dates: scores.dates,
  };
}

function fixtureRuleRows(fixtures: Fixtures) {
  return fixtures.rules.map((r) => ({
    rule_id: str(r.rule_id),
    metric: str(r.metric),
    post_type: r.post_type === "" ? null : r.post_type,
    min_per_day: r.min_per_day,
    window_start: r.window_start === "" ? null : r.window_start,
    window_end: r.window_end === "" ? null : r.window_end,
    scope: r.scope,
    platforms: Array.isArray(r.platforms)
      ? r.platforms
      : ["Facebook", "TikTok", "YouTube", "Zalo"],
    aggregate: r.aggregate !== false,
    effective_from: r.effective_from,
    note: r.note,
  }));
}

function fixtureEvidenceRows(fixtures: Fixtures) {
  const evidenceInputs = fixtures.evidence.map(toEvidenceInput);
  const companyRefs: CompanyPostRef[] = [
    ...fixtures.verificationCompanyPosts.map((p) => ({
      company_post_id: str(p.company_post_id),
      platform: strOrNull(p.platform),
      approval: strOrNull(p.approval),
    })),
    ...fixtures.companyPosts.map((p) => ({
      company_post_id: str(p.company_post_id),
      platform: strOrNull(p.platform),
      approval: strOrNull(p.approval),
    })),
  ];
  const windowRules: WindowRule[] = fixtures.rules.map((r) => ({
    metric: str(r.metric),
    post_type: r.post_type == null ? "" : str(r.post_type),
    window_start: strOrNull(r.window_start),
    window_end: strOrNull(r.window_end),
    effective_from: strOrNull(r.effective_from),
  }));
  const existingPosts: ExistingPostRef[] = fixtures.posts.map((p) => ({
    post_id: str(p.post_id),
    canonical_post_id: str(p.post_id),
    platform: str(p.platform),
    evidence_status: str(p.evidence_status),
  }));
  const assessContext = {
    urlLookup: fixtures.urlLookup.map(
      (u): UrlLookupRow => ({
        lookup_url: str(u.lookup_url),
        platform: str(u.platform),
        canonical_object_id: str(u.canonical_object_id),
        object_type: strOrNull(u.object_type),
        access_status: str(u.access_status),
      }),
    ),
    verificationPosts: fixtures.verificationPosts.map(
      (p): VerificationPostRow => ({
        canonical_post_id: str(p.canonical_post_id),
        owner_account_id: str(p.owner_account_id),
        platform: strOrNull(p.platform),
        published_at: str(p.published_at),
        post_type: str(p.post_type),
        company_post_id: strOrNull(p.company_post_id),
        visibility: strOrNull(p.visibility),
      }),
    ),
    verificationActions: fixtures.verificationActions.map(
      (a): VerificationActionRow => ({
        action_id: str(a.action_id),
        account_id: str(a.account_id),
        platform: strOrNull(a.platform),
        company_post_id: strOrNull(a.company_post_id),
        action: str(a.action),
        observed_at: strOrNull(a.observed_at),
      }),
    ),
    submissions: evidenceInputs,
    existingPosts,
    companyPosts: companyRefs,
    rules: windowRules,
  };

  return evidenceInputs.map((s) => {
    const assessed = assessSubmission(s, assessContext);
    const taskDate =
      s.task_date && /^\d{4}-\d{2}-\d{2}$/.test(s.task_date)
        ? s.task_date
        : s.submitted_at.slice(0, 10);
    return {
      submission_id: s.submission_id,
      broker_id: s.broker_id,
      account_claim: s.account_claim,
      platform: s.platform,
      metric: s.metric,
      post_type_claim: s.post_type_claim,
      company_post_id: s.company_post_id,
      submitted_url: s.submitted_url,
      image_file: s.image_file,
      submitted_at: s.submitted_at,
      task_date: taskDate,
      status: "PENDING",
      warning_flags: assessed.flags,
      review_note: null,
      reviewed_at: null,
      reviewed_by: null,
      canonical_object_id: assessed.canonicalObjectId,
    };
  });
}

/**
 * Hard reset: if catalogs are already loaded, drop only demo-marked rows.
 * Empty database still wipes and reseeds the full fixture.
 */
export async function hardResetFixture(options?: { full?: boolean }) {
  const fixtures = loadAllFixtures();
  const supabase = createServerClient();
  const probe = await supabase
    .from("brokers")
    .select("broker_id", { count: "exact", head: true });
  if (probe.error) throw new Error(probe.error.message);
  if (!options?.full && (probe.count ?? 0) > 0) {
    return restoreDemoOverlay(supabase, fixtures);
  }

  await clearAll(supabase);

  try {
    const seededRules = fixtureRuleRows(fixtures);
    await upsert(supabase, "rules", seededRules);
    await createRulesVersion(supabase, {
      rules: seededRules.map((r) => normalizeRuleRow(r)),
      source: "seed",
      summaryPrefix: "Đang áp dụng · Seed",
      actorRole: "executive",
    });

    await upsert(
      supabase,
      "brokers",
      fixtures.brokers.map((b) => ({
        broker_id: b.broker_id,
        display_name: b.display_name,
        team: b.team,
        pilot: bool01(b.pilot),
        active: bool01(b.active),
        consent_scope: b.consent_scope,
        department_id: b.department_id,
        department_name: b.department_name,
      })),
    );

    await upsert(
      supabase,
      "accounts",
      fixtures.accounts.map((a) => ({
        account_id: a.account_id,
        broker_id: a.broker_id,
        platform: a.platform,
        account_url: a.account_url,
        authorized_mock: bool01(a.authorized_mock),
        like_coverage: a.like_coverage,
        share_coverage: a.share_coverage,
        comment_coverage: a.comment_coverage,
        post_coverage: a.post_coverage,
      })),
    );

    await upsert(
      supabase,
      "company_posts",
      fixtures.companyPosts.map((p) => ({
        company_post_id: p.company_post_id,
        assigned_date: p.assigned_date,
        platform: p.platform,
        post_url: p.post_url,
        topic: p.topic,
        approval: p.approval,
        allow_like: bool01(p.allow_like),
        allow_share: bool01(p.allow_share),
        allow_comment: bool01(p.allow_comment),
        allow_adapt: bool01(p.allow_adapt),
      })),
    );

    await upsert(
      supabase,
      "interaction_events",
      fixtureInteractionRows(fixtures),
    );

    await upsert(supabase, "post_events", fixturePostRows(fixtures));

    await upsert(
      supabase,
      "url_lookup",
      fixtures.urlLookup.map((u) => ({
        lookup_url: u.lookup_url,
        platform: u.platform,
        canonical_object_id: u.canonical_object_id,
        object_type: u.object_type,
        access_status: u.access_status,
      })),
    );

    await upsert(
      supabase,
      "verification_posts",
      fixtures.verificationPosts.map((p) => ({
        canonical_post_id: p.canonical_post_id,
        owner_account_id: p.owner_account_id,
        platform: p.platform,
        published_at: p.published_at,
        post_type: p.post_type,
        company_post_id: p.company_post_id,
        visibility: p.visibility,
        caption_observed: p.caption_observed,
      })),
    );

    await upsert(
      supabase,
      "verification_actions",
      fixtures.verificationActions.map((a) => ({
        action_id: a.action_id,
        account_id: a.account_id,
        platform: a.platform,
        company_post_id: a.company_post_id,
        action: a.action,
        observed_at: a.observed_at,
        source_status: a.source_status,
      })),
    );

    await upsert(
      supabase,
      "verification_company_posts",
      fixtures.verificationCompanyPosts.map((p) => ({
        company_post_id: p.company_post_id,
        platform: p.platform,
        assigned_date: p.assigned_date,
        source_url: p.source_url,
        approval: p.approval,
      })),
    );

    await upsert(supabase, "evidence_submissions", fixtureEvidenceRows(fixtures));

    const scores = await recomputeScores();

    await supabase.from("audit_log").insert({
      actor_role: "executive",
      action: "HARD_RESET_FIXTURE",
      entity_type: "system",
      entity_id: null,
      detail: { score_rows: scores.rows, dates: scores.dates },
    });

    return {
      mode: "seed" as const,
      brokers: fixtures.brokers.length,
      accounts: fixtures.accounts.length,
      interactions: fixtures.interactions.length,
      posts: fixtures.posts.length,
      evidence: fixtures.evidence.length,
      scoreRows: scores.rows,
      dates: scores.dates,
    } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Seed sau khi xóa bị lỗi: ${message}. Bấm Hard reset lại để seed tiếp (upsert an toàn).`,
    );
  }
}
