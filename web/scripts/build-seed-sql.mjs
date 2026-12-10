/**
 * Build chunked SQL INSERT files from parsed JSON for Supabase seeding.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "../data");
const sqlDir = path.join(__dirname, "../data/sql");
fs.mkdirSync(sqlDir, { recursive: true });

function esc(v) {
  if (v === null || v === undefined || v === "") return "NULL";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function bool01(v) {
  return v === 1 || v === true || v === "1" ? true : false;
}

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, `${name}.json`), "utf8"));
}

function writeChunks(basename, statements, chunkSize = 200) {
  let part = 0;
  for (let i = 0; i < statements.length; i += chunkSize) {
    part += 1;
    const chunk = statements.slice(i, i + chunkSize).join("\n");
    const file = path.join(sqlDir, `${basename}_${String(part).padStart(3, "0")}.sql`);
    fs.writeFileSync(file, chunk + "\n");
  }
  console.log(`${basename}: ${statements.length} statements → ${part} files`);
}

// Truncate for re-seed
fs.writeFileSync(
  path.join(sqlDir, "000_truncate.sql"),
  `truncate table
  public.score_daily,
  public.audit_log,
  public.evidence_submissions,
  public.interaction_events,
  public.post_events,
  public.verification_actions,
  public.verification_posts,
  public.verification_company_posts,
  public.url_lookup,
  public.accounts,
  public.company_posts,
  public.rules,
  public.brokers
restart identity cascade;
`,
);

const rules = load("rules").map((r) => {
  const postType = r.post_type === "" || r.post_type == null ? null : r.post_type;
  const ws = r.window_start === "" ? null : r.window_start;
  const we = r.window_end === "" ? null : r.window_end;
  return `insert into public.rules(rule_id,metric,post_type,min_per_day,window_start,window_end,scope,effective_from,note) values (${esc(r.rule_id)},${esc(r.metric)},${esc(postType)},${esc(r.min_per_day)},${esc(ws)},${esc(we)},${esc(r.scope)},${esc(r.effective_from)},${esc(r.note)}) on conflict (rule_id) do update set min_per_day=excluded.min_per_day, window_start=excluded.window_start, window_end=excluded.window_end, note=excluded.note;`;
});
writeChunks("01_rules", rules, 50);

const brokers = load("brokers").map(
  (b) =>
    `insert into public.brokers(broker_id,display_name,team,pilot,active,consent_scope,department_id,department_name) values (${esc(b.broker_id)},${esc(b.display_name)},${esc(b.team)},${bool01(b.pilot)},${bool01(b.active)},${esc(b.consent_scope)},${esc(b.department_id)},${esc(b.department_name)}) on conflict (broker_id) do nothing;`,
);
writeChunks("02_brokers", brokers, 100);

const accounts = load("accounts").map(
  (a) =>
    `insert into public.accounts(account_id,broker_id,platform,account_url,authorized_mock,like_coverage,share_coverage,comment_coverage,post_coverage) values (${esc(a.account_id)},${esc(a.broker_id)},${esc(a.platform)},${esc(a.account_url)},${bool01(a.authorized_mock)},${esc(a.like_coverage)},${esc(a.share_coverage)},${esc(a.comment_coverage)},${esc(a.post_coverage)}) on conflict (account_id) do nothing;`,
);
writeChunks("03_accounts", accounts, 150);

const companyPosts = load("company_posts").map(
  (p) =>
    `insert into public.company_posts(company_post_id,assigned_date,platform,post_url,topic,approval,allow_like,allow_share,allow_comment,allow_adapt) values (${esc(p.company_post_id)},${esc(p.assigned_date)},${esc(p.platform)},${esc(p.post_url)},${esc(p.topic)},${esc(p.approval)},${bool01(p.allow_like)},${bool01(p.allow_share)},${bool01(p.allow_comment)},${bool01(p.allow_adapt)}) on conflict (company_post_id) do nothing;`,
);
writeChunks("04_company_posts", companyPosts, 50);

function localDateFromIso(iso) {
  // Keep date part if already offset; fixtures are +07:00
  const d = new Date(iso);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(d);
}

const interactions = load("interactions").map((e) => {
  const localDate = localDateFromIso(e.timestamp);
  return `insert into public.interaction_events(event_id,broker_id,account_id,platform,company_post_id,action,occurred_at,evidence_status,source,evidence_url,local_date) values (${esc(e.event_id)},${esc(e.broker_id)},${esc(e.account_id)},${esc(e.platform)},${esc(e.company_post_id)},${esc(e.action)},${esc(e.timestamp)},${esc(e.evidence_status)},${esc(e.source)},${esc(e.evidence_url)},${esc(localDate)}) on conflict (event_id) do nothing;`;
});
writeChunks("05_interactions", interactions, 200);

const posts = load("posts").map((p) => {
  const localDate = localDateFromIso(p.timestamp);
  const canonical = p.post_id;
  return `insert into public.post_events(post_id,broker_id,account_id,platform,occurred_at,post_type,company_post_id,post_url,canonical_post_id,evidence_status,source,caption_sample,local_date) values (${esc(p.post_id)},${esc(p.broker_id)},${esc(p.account_id)},${esc(p.platform)},${esc(p.timestamp)},${esc(p.post_type)},${esc(p.company_post_id)},${esc(p.post_url)},${esc(canonical)},${esc(p.evidence_status)},${esc(p.source)},${esc(p.caption_sample)},${esc(localDate)}) on conflict (post_id) do nothing;`;
});
writeChunks("06_posts", posts, 200);

const urlLookup = load("url_lookup").map(
  (u) =>
    `insert into public.url_lookup(lookup_url,platform,canonical_object_id,object_type,access_status) values (${esc(u.lookup_url)},${esc(u.platform)},${esc(u.canonical_object_id)},${esc(u.object_type)},${esc(u.access_status)}) on conflict (lookup_url) do nothing;`,
);
writeChunks("07_url_lookup", urlLookup, 50);

const vPosts = load("verification_posts").map(
  (p) =>
    `insert into public.verification_posts(canonical_post_id,owner_account_id,platform,published_at,post_type,company_post_id,visibility,caption_observed) values (${esc(p.canonical_post_id)},${esc(p.owner_account_id)},${esc(p.platform)},${esc(p.published_at)},${esc(p.post_type)},${esc(p.company_post_id)},${esc(p.visibility)},${esc(p.caption_observed)}) on conflict (canonical_post_id) do nothing;`,
);
writeChunks("08_verification_posts", vPosts, 50);

const vActions = load("verification_actions").map(
  (a) =>
    `insert into public.verification_actions(action_id,account_id,platform,company_post_id,action,observed_at,source_status) values (${esc(a.action_id)},${esc(a.account_id)},${esc(a.platform)},${esc(a.company_post_id)},${esc(a.action)},${esc(a.observed_at)},${esc(a.source_status)}) on conflict (action_id) do nothing;`,
);
writeChunks("09_verification_actions", vActions, 50);

const vCompany = load("verification_company_posts").map(
  (p) =>
    `insert into public.verification_company_posts(company_post_id,platform,assigned_date,source_url,approval) values (${esc(p.company_post_id)},${esc(p.platform)},${esc(p.assigned_date)},${esc(p.source_url)},${esc(p.approval)}) on conflict (company_post_id) do nothing;`,
);
writeChunks("10_verification_company", vCompany, 50);

const evidence = load("evidence_submissions").map(
  (s) =>
    `insert into public.evidence_submissions(submission_id,broker_id,account_claim,platform,metric,post_type_claim,company_post_id,submitted_url,image_file,submitted_at,status) values (${esc(s.submission_id)},${esc(s.broker_id)},${esc(s.account_claim)},${esc(s.platform)},${esc(s.metric)},${esc(s.post_type_claim)},${esc(s.company_post_id)},${esc(s.submitted_url)},${esc(s.image_file)},${esc(s.submitted_at)},'PENDING') on conflict (submission_id) do nothing;`,
);
writeChunks("11_evidence", evidence, 50);

console.log("SQL chunks written to", sqlDir);
