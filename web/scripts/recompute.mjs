/**
 * One-shot KPI recompute against Supabase using anon/service key from .env.local
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");
const envPath = path.join(webRoot, ".env.local");
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isInWindow(iso, windowStart, windowEnd) {
  if (!windowStart || !windowEnd) return true;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const minutes = hour * 60 + minute;
  const parse = (hm) => {
    if (hm === "24:00") return 24 * 60;
    const [h, m] = hm.split(":").map(Number);
    return h * 60 + m;
  };
  const start = parse(windowStart);
  const end = parse(windowEnd);
  return minutes >= start && minutes < end;
}

async function fetchAll(table, columns = "*") {
  const rows = [];
  let from = 0;
  const pageSize = 1000;
  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, to);
    if (error) throw error;
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

async function main() {
  const [brokers, rules, accounts, companyPosts, interactions, posts] =
    await Promise.all([
      fetchAll("brokers", "broker_id"),
      fetchAll("rules", "*"),
      fetchAll("accounts", "account_id, broker_id"),
      fetchAll("company_posts", "company_post_id"),
      fetchAll("interaction_events", "*"),
      fetchAll("post_events", "*"),
    ]);

  console.log({
    brokers: brokers.length,
    rules: rules.length,
    accounts: accounts.length,
    companyPosts: companyPosts.length,
    interactions: interactions.length,
    posts: posts.length,
  });

  if (!brokers.length) throw new Error("No brokers — seed first");

  const accountSet = new Set(accounts.map((a) => a.account_id));
  const companySet = new Set(companyPosts.map((c) => c.company_post_id));
  const accountOwner = new Map(accounts.map((a) => [a.account_id, a.broker_id]));
  const dates = Array.from(
    new Set([
      ...interactions.map((x) => x.local_date),
      ...posts.map((x) => x.local_date),
    ]),
  ).sort();

  const ruleTarget = (metric, postType) => {
    const match = rules.find((r) => {
      if (r.metric !== metric) return false;
      const pt = r.post_type ?? "";
      if (metric === "POST") return pt === postType || (postType === "ALL" && pt === "ALL");
      return !pt;
    });
    return {
      target: match?.min_per_day ?? 0,
      window_start: match?.window_start ?? null,
      window_end: match?.window_end ?? null,
    };
  };

  const likeKey = new Set();
  const shareKey = new Set();
  const commentKey = new Set();
  const postKey = new Set();
  const bag = new Map();
  const keyOf = (b, d, m, p) => `${b}|${d}|${m}|${p}`;
  const bump = (b, d, m, p, field, n = 1) => {
    const k = keyOf(b, d, m, p);
    const cur = bag.get(k) ?? {
      verified: 0,
      inWindow: 0,
      pending: 0,
      unavailable: 0,
      rejected: 0,
    };
    cur[field] += n;
    bag.set(k, cur);
  };

  for (const ev of interactions) {
    const metric = ev.action;
    if (!["LIKE", "SHARE", "COMMENT"].includes(metric)) continue;
    const invalidAccount = !accountSet.has(ev.account_id);
    const wrongOwner =
      accountOwner.get(ev.account_id) &&
      accountOwner.get(ev.account_id) !== ev.broker_id;
    const invalidCompany =
      !ev.company_post_id || !companySet.has(ev.company_post_id);
    if (ev.evidence_status === "PENDING") {
      bump(ev.broker_id, ev.local_date, metric, "", "pending");
      continue;
    }
    if (ev.evidence_status === "UNAVAILABLE") {
      bump(ev.broker_id, ev.local_date, metric, "", "unavailable");
      continue;
    }
    if (
      ev.evidence_status === "REJECTED" ||
      invalidAccount ||
      wrongOwner ||
      invalidCompany
    ) {
      bump(ev.broker_id, ev.local_date, metric, "", "rejected");
      continue;
    }
    if (ev.evidence_status !== "VERIFIED") continue;
    const dedupe = `${ev.broker_id}|${ev.company_post_id}|${metric}|${ev.local_date}`;
    const set =
      metric === "LIKE" ? likeKey : metric === "SHARE" ? shareKey : commentKey;
    if (set.has(dedupe)) continue;
    set.add(dedupe);
    bump(ev.broker_id, ev.local_date, metric, "", "verified");
  }

  const adaptedRule = ruleTarget("POST", "COMPANY_ADAPTED");
  const selfRule = ruleTarget("POST", "SELF_CREATED");

  for (const post of posts) {
    const postType = post.post_type;
    if (postType !== "COMPANY_ADAPTED" && postType !== "SELF_CREATED") continue;
    const typeRule =
      postType === "COMPANY_ADAPTED" ? adaptedRule : selfRule;
    const invalidAccount = !accountSet.has(post.account_id);
    const wrongOwner =
      accountOwner.get(post.account_id) &&
      accountOwner.get(post.account_id) !== post.broker_id;
    const needsCompany = postType === "COMPANY_ADAPTED";
    const invalidCompany =
      needsCompany &&
      (!post.company_post_id || !companySet.has(post.company_post_id));
    if (post.evidence_status === "PENDING") {
      bump(post.broker_id, post.local_date, "POST", postType, "pending");
      continue;
    }
    if (post.evidence_status === "UNAVAILABLE") {
      bump(post.broker_id, post.local_date, "POST", postType, "unavailable");
      continue;
    }
    if (
      post.evidence_status === "REJECTED" ||
      invalidAccount ||
      wrongOwner ||
      invalidCompany
    ) {
      bump(post.broker_id, post.local_date, "POST", postType, "rejected");
      continue;
    }
    if (post.evidence_status !== "VERIFIED") continue;
    const canon = `${post.platform}|${post.canonical_post_id}`;
    if (postKey.has(canon)) continue;
    postKey.add(canon);
    const inWin = isInWindow(
      post.occurred_at,
      typeRule.window_start,
      typeRule.window_end,
    );
    bump(post.broker_id, post.local_date, "POST", postType, "verified");
    if (inWin) {
      bump(post.broker_id, post.local_date, "POST", postType, "inWindow");
    }
  }

  const metrics = [
    ["LIKE", ""],
    ["SHARE", ""],
    ["COMMENT", ""],
    ["POST", "COMPANY_ADAPTED"],
    ["POST", "SELF_CREATED"],
  ];
  const rows = [];
  const empty = () => ({
    verified: 0,
    inWindow: 0,
    pending: 0,
    unavailable: 0,
    rejected: 0,
  });
  for (const b of brokers) {
    for (const date of dates) {
      for (const [metric, postType] of metrics) {
        const { target } = ruleTarget(metric, postType || "ALL");
        const agg = bag.get(keyOf(b.broker_id, date, metric, postType)) ?? empty();
        const counted =
          metric === "POST" && postType && postType !== "ALL"
            ? agg.inWindow
            : agg.verified;
        const achieved = counted >= target && target > 0;
        rows.push({
          broker_id: b.broker_id,
          local_date: date,
          metric,
          post_type: postType,
          target,
          verified_count: agg.verified,
          in_window_count: agg.inWindow,
          pending_count: agg.pending,
          unavailable_count: agg.unavailable,
          rejected_count: agg.rejected,
          shortfall: Math.max(0, target - counted),
          achieved,
          determinable: agg.pending + agg.unavailable === 0 || achieved,
        });
      }
      const adapted = rows.find(
        (r) =>
          r.broker_id === b.broker_id &&
          r.local_date === date &&
          r.metric === "POST" &&
          r.post_type === "COMPANY_ADAPTED",
      );
      const self = rows.find(
        (r) =>
          r.broker_id === b.broker_id &&
          r.local_date === date &&
          r.metric === "POST" &&
          r.post_type === "SELF_CREATED",
      );
      const aAgg =
        bag.get(keyOf(b.broker_id, date, "POST", "COMPANY_ADAPTED")) ?? empty();
      const sAgg =
        bag.get(keyOf(b.broker_id, date, "POST", "SELF_CREATED")) ?? empty();
      const target = (adapted?.target ?? 0) + (self?.target ?? 0);
      const achieved =
        target > 0 &&
        (!adaptedRule.target || adapted?.achieved) &&
        (!selfRule.target || self?.achieved);
      rows.push({
        broker_id: b.broker_id,
        local_date: date,
        metric: "POST",
        post_type: "ALL",
        target,
        verified_count: aAgg.verified + sAgg.verified,
        in_window_count: aAgg.inWindow + sAgg.inWindow,
        pending_count: aAgg.pending + sAgg.pending,
        unavailable_count: aAgg.unavailable + sAgg.unavailable,
        rejected_count: aAgg.rejected + sAgg.rejected,
        shortfall: Math.max(
          0,
          (adapted?.shortfall ?? 0) + (self?.shortfall ?? 0),
        ),
        achieved: Boolean(achieved),
        determinable:
          aAgg.pending + aAgg.unavailable + sAgg.pending + sAgg.unavailable ===
            0 || Boolean(achieved),
      });
    }
  }

  await supabase.from("score_daily").delete().gte("id", 0);
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    let lastError = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const { error } = await supabase.from("score_daily").insert(chunk);
      if (!error) {
        lastError = null;
        break;
      }
      lastError = error;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
    if (lastError) throw lastError;
    console.log(`inserted ${Math.min(i + chunkSize, rows.length)}/${rows.length}`);
  }
  console.log("done", rows.length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
