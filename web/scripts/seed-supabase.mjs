/**
 * Seed Supabase from web/data/*.json using the service role key.
 * Usage: set SUPABASE_SERVICE_ROLE_KEY in web/.env.local then:
 *   node scripts/seed-supabase.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");

function loadEnvLocal() {
  const envPath = path.join(webRoot, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    if (!process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(webRoot, "data", `${name}.json`), "utf8"));
}

function bool01(v) {
  return v === 1 || v === true || v === "1";
}

function localDateFromIso(iso) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

async function upsert(table, rows, chunkSize = 500) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from(table).upsert(chunk);
    if (error) throw new Error(`${table} @${i}: ${error.message}`);
    console.log(`${table}: ${Math.min(i + chunkSize, rows.length)}/${rows.length}`);
  }
}

async function main() {
  // Clear dependent tables via SQL RPC-less deletes in FK-safe order
  const tables = [
    "score_daily",
    "audit_log",
    "evidence_submissions",
    "interaction_events",
    "post_events",
    "verification_actions",
    "verification_posts",
    "verification_company_posts",
    "url_lookup",
    "accounts",
    "company_posts",
    "rules",
    "brokers",
  ];
  for (const t of tables) {
    const { error } = await supabase.from(t).delete().neq(
      t === "score_daily" || t === "audit_log" ? "id" : Object.keys(load(
        t === "interaction_events" ? "interactions"
          : t === "post_events" ? "posts"
          : t === "company_posts" ? "company_posts"
          : t === "verification_company_posts" ? "verification_company_posts"
          : t === "verification_posts" ? "verification_posts"
          : t === "verification_actions" ? "verification_actions"
          : t === "url_lookup" ? "url_lookup"
          : t === "evidence_submissions" ? "evidence_submissions"
          : t === "accounts" ? "accounts"
          : t === "rules" ? "rules"
          : "brokers"
      )[0] || { x: 1 }, "x")[0] ?? "broker_id",
      "__never__",
    );
    // Simpler: use raw SQL through rest is hard; delete with filter true via gte
    void error;
  }

  // Prefer truncate via a single awkward workaround: delete all with not-null pk match
  for (const t of tables) {
    const { error } = await supabase.rpc("exec_sql", { q: `truncate ${t} cascade` }).maybeSingle?.();
    void error;
  }

  // Direct deletes that work without custom RPC
  await supabase.from("score_daily").delete().gte("id", 0);
  await supabase.from("audit_log").delete().gte("id", 0);
  await supabase.from("evidence_submissions").delete().neq("submission_id", "");
  await supabase.from("interaction_events").delete().neq("event_id", "");
  await supabase.from("post_events").delete().neq("post_id", "");
  await supabase.from("verification_actions").delete().neq("action_id", "");
  await supabase.from("verification_posts").delete().neq("canonical_post_id", "");
  await supabase.from("verification_company_posts").delete().neq("company_post_id", "");
  await supabase.from("url_lookup").delete().neq("lookup_url", "");
  await supabase.from("accounts").delete().neq("account_id", "");
  await supabase.from("company_posts").delete().neq("company_post_id", "");
  await supabase.from("rules").delete().neq("rule_id", "");
  await supabase.from("brokers").delete().neq("broker_id", "");

  await upsert(
    "rules",
    load("rules").map((r) => ({
      rule_id: r.rule_id,
      metric: r.metric,
      post_type: r.post_type === "" ? null : r.post_type,
      min_per_day: r.min_per_day,
      window_start: r.window_start === "" ? null : r.window_start,
      window_end: r.window_end === "" ? null : r.window_end,
      scope: r.scope,
      effective_from: r.effective_from,
      note: r.note,
    })),
  );

  await upsert(
    "brokers",
    load("brokers").map((b) => ({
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
    "accounts",
    load("accounts").map((a) => ({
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
    "company_posts",
    load("company_posts").map((p) => ({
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
    "interaction_events",
    load("interactions").map((e) => ({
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
      local_date: localDateFromIso(e.timestamp),
      is_duplicate: false,
      invalid_reason: null,
    })),
  );

  await upsert(
    "post_events",
    load("posts").map((p) => ({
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
      local_date: localDateFromIso(p.timestamp),
      in_window: null,
      is_duplicate: false,
      invalid_reason: null,
    })),
  );

  await upsert(
    "url_lookup",
    load("url_lookup").map((u) => ({
      lookup_url: u.lookup_url,
      platform: u.platform,
      canonical_object_id: u.canonical_object_id,
      object_type: u.object_type,
      access_status: u.access_status,
    })),
  );

  await upsert(
    "verification_posts",
    load("verification_posts").map((p) => ({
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
    "verification_actions",
    load("verification_actions").map((a) => ({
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
    "verification_company_posts",
    load("verification_company_posts").map((p) => ({
      company_post_id: p.company_post_id,
      platform: p.platform,
      assigned_date: p.assigned_date,
      source_url: p.source_url,
      approval: p.approval,
    })),
  );

  await upsert(
    "evidence_submissions",
    load("evidence_submissions").map((s) => ({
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
      status: "PENDING",
      warning_flags: [],
    })),
  );

  console.log("Seed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
