import type { Rule } from "./types";
import { isInWindow } from "./timeWindow";
import { ALL_PLATFORMS } from "./filters";

type Interaction = {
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

type PostEvent = {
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

type Account = { account_id: string; broker_id: string };
type CompanyPost = { company_post_id: string };

export type ScoreRow = {
  broker_id: string;
  local_date: string;
  metric: string;
  post_type: string;
  platform: string;
  target: number;
  verified_count: number;
  in_window_count: number;
  pending_count: number;
  unavailable_count: number;
  rejected_count: number;
  shortfall: number;
  achieved: boolean;
  determinable: boolean;
};

type Agg = {
  verified: number;
  inWindow: number;
  pending: number;
  unavailable: number;
  rejected: number;
};

function normalizeRule(rule: Rule): Rule {
  const platforms =
    Array.isArray(rule.platforms) && rule.platforms.length > 0
      ? rule.platforms
      : [...ALL_PLATFORMS];
  return {
    ...rule,
    platforms,
    aggregate: rule.aggregate !== false,
  };
}

/**
 * Find rule for metric + post type.
 * When `asOfDate` is set (YYYY-MM-DD), only rules with effective_from ≤ date
 * apply; if several match, pick the latest effective_from.
 */
export function findRule(
  rules: Rule[],
  metric: string,
  postType: string,
  asOfDate?: string,
): Rule | null {
  const candidates = rules
    .map(normalizeRule)
    .filter((r) => {
      if (r.metric !== metric) return false;
      const pt = r.post_type ?? "";
      if (metric === "POST") {
        if (!(pt === postType || (postType === "ALL" && pt === "ALL"))) {
          return false;
        }
      } else if (pt) {
        return false;
      }
      if (asOfDate && r.effective_from && r.effective_from > asOfDate) {
        return false;
      }
      return true;
    })
    .sort((a, b) =>
      String(b.effective_from || "").localeCompare(
        String(a.effective_from || ""),
      ),
    );
  return candidates[0] ?? null;
}

/** Rules in force on a calendar day (effective_from ≤ date). */
export function rulesEffectiveOn(rules: Rule[], date: string): Rule[] {
  return rules
    .map(normalizeRule)
    .filter((r) => !r.effective_from || r.effective_from <= date);
}

function emptyAgg(): Agg {
  return {
    verified: 0,
    inWindow: 0,
    pending: 0,
    unavailable: 0,
    rejected: 0,
  };
}

/**
 * Classify interactions/posts, apply dedupe + validity, and build score_daily rows.
 * Supports per-rule platforms + aggregate (cộng dồn) vs per-platform buckets.
 */
export function computeScores(input: {
  brokerIds: string[];
  dates: string[];
  rules: Rule[];
  accounts: Account[];
  companyPosts: CompanyPost[];
  interactions: Interaction[];
  posts: PostEvent[];
}): ScoreRow[] {
  const accountSet = new Set(input.accounts.map((a) => a.account_id));
  const companySet = new Set(input.companyPosts.map((c) => c.company_post_id));
  const accountOwner = new Map(
    input.accounts.map((a) => [a.account_id, a.broker_id]),
  );

  const rules = input.rules.map(normalizeRule);
  const likeKey = new Set<string>();
  const shareKey = new Set<string>();
  const commentKey = new Set<string>();
  const postKey = new Set<string>();

  /** key: broker|date|metric|postType|platform */
  const bag = new Map<string, Agg>();

  const keyOf = (
    brokerId: string,
    date: string,
    metric: string,
    postType: string,
    platform: string,
  ) => `${brokerId}|${date}|${metric}|${postType}|${platform}`;

  const bump = (
    brokerId: string,
    date: string,
    metric: string,
    postType: string,
    platform: string,
    field: keyof Agg,
    n = 1,
  ) => {
    const k = keyOf(brokerId, date, metric, postType, platform);
    const cur = bag.get(k) ?? emptyAgg();
    cur[field] += n;
    bag.set(k, cur);
  };

  /**
   * Bump according to rule aggregate mode: '' rollup and/or per-platform.
   */
  const bumpForRule = (
    rule: Rule | null,
    brokerId: string,
    date: string,
    metric: string,
    postType: string,
    eventPlatform: string,
    field: keyof Agg,
  ) => {
    if (!rule) {
      bump(brokerId, date, metric, postType, "", field);
      return;
    }
    if (!rule.platforms.includes(eventPlatform)) return;

    if (rule.aggregate || rule.platforms.length <= 1) {
      bump(brokerId, date, metric, postType, "", field);
    } else {
      bump(brokerId, date, metric, postType, eventPlatform, field);
      bump(brokerId, date, metric, postType, "", field);
    }
  };

  for (const ev of input.interactions) {
    const status = ev.evidence_status;
    const metric = ev.action;
    if (!["LIKE", "SHARE", "COMMENT"].includes(metric)) continue;

    const rule = findRule(rules, metric, "", ev.local_date);
    if (rule && !rule.platforms.includes(ev.platform)) continue;

    const invalidAccount = !accountSet.has(ev.account_id);
    const wrongOwner =
      accountOwner.get(ev.account_id) !== undefined &&
      accountOwner.get(ev.account_id) !== ev.broker_id;
    const invalidCompany =
      !ev.company_post_id || !companySet.has(ev.company_post_id);

    if (status === "PENDING") {
      bumpForRule(rule, ev.broker_id, ev.local_date, metric, "", ev.platform, "pending");
      continue;
    }
    if (status === "UNAVAILABLE") {
      bumpForRule(
        rule,
        ev.broker_id,
        ev.local_date,
        metric,
        "",
        ev.platform,
        "unavailable",
      );
      continue;
    }
    if (status === "REJECTED" || invalidAccount || wrongOwner || invalidCompany) {
      bumpForRule(rule, ev.broker_id, ev.local_date, metric, "", ev.platform, "rejected");
      continue;
    }
    if (status !== "VERIFIED") continue;

    const perPlatform = rule && !rule.aggregate && rule.platforms.length > 1;
    const dedupe = perPlatform
      ? `${ev.broker_id}|${ev.company_post_id}|${metric}|${ev.local_date}|${ev.platform}`
      : `${ev.broker_id}|${ev.company_post_id}|${metric}|${ev.local_date}`;
    const set =
      metric === "LIKE" ? likeKey : metric === "SHARE" ? shareKey : commentKey;
    if (set.has(dedupe)) continue;
    set.add(dedupe);
    bumpForRule(rule, ev.broker_id, ev.local_date, metric, "", ev.platform, "verified");
  }

  for (const post of input.posts) {
    const status = post.evidence_status;
    const postType = post.post_type;
    // POST chỉ ghi nhận theo COMPANY_ADAPTED / SELF_CREATED — không có rule/bucket ALL.
    const typeRule =
      postType === "COMPANY_ADAPTED"
        ? findRule(rules, "POST", "COMPANY_ADAPTED", post.local_date)
        : postType === "SELF_CREATED"
          ? findRule(rules, "POST", "SELF_CREATED", post.local_date)
          : null;

    if (!typeRule) continue;
    if (!typeRule.platforms.includes(post.platform)) continue;

    const invalidAccount = !accountSet.has(post.account_id);
    const wrongOwner =
      accountOwner.get(post.account_id) !== undefined &&
      accountOwner.get(post.account_id) !== post.broker_id;
    const needsCompany = postType === "COMPANY_ADAPTED";
    const invalidCompany =
      needsCompany &&
      (!post.company_post_id || !companySet.has(post.company_post_id));

    const applyStatus = (field: keyof Agg) => {
      bumpForRule(
        typeRule,
        post.broker_id,
        post.local_date,
        "POST",
        postType,
        post.platform,
        field,
      );
    };

    if (status === "PENDING") {
      applyStatus("pending");
      continue;
    }
    if (status === "UNAVAILABLE") {
      applyStatus("unavailable");
      continue;
    }
    if (status === "REJECTED" || invalidAccount || wrongOwner || invalidCompany) {
      applyStatus("rejected");
      continue;
    }
    if (status !== "VERIFIED") continue;

    const canon = `${post.platform}|${post.canonical_post_id}`;
    if (postKey.has(canon)) continue;
    postKey.add(canon);

    const inWin = isInWindow(
      post.occurred_at,
      typeRule.window_start ?? null,
      typeRule.window_end ?? null,
    );

    applyStatus("verified");
    if (inWin) applyStatus("inWindow");
  }

  /** Score specs: POST tổng (ALL) được tổng hợp sau từ 2 loại con. */
  const metrics: { metric: string; postType: string }[] = [
    { metric: "LIKE", postType: "" },
    { metric: "SHARE", postType: "" },
    { metric: "COMMENT", postType: "" },
    { metric: "POST", postType: "COMPANY_ADAPTED" },
    { metric: "POST", postType: "SELF_CREATED" },
  ];

  const rows: ScoreRow[] = [];

  const pushRow = (
    brokerId: string,
    date: string,
    metric: string,
    postType: string,
    platform: string,
    target: number,
    agg: Agg,
  ) => {
    const counted =
      metric === "POST" && postType && postType !== "ALL"
        ? agg.inWindow
        : agg.verified;
    const achieved = target > 0 && counted >= target;
    rows.push({
      broker_id: brokerId,
      local_date: date,
      metric,
      post_type: postType,
      platform,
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
  };

  const sumAgg = (a: Agg, b: Agg): Agg => ({
    verified: a.verified + b.verified,
    inWindow: a.inWindow + b.inWindow,
    pending: a.pending + b.pending,
    unavailable: a.unavailable + b.unavailable,
    rejected: a.rejected + b.rejected,
  });

  for (const brokerId of input.brokerIds) {
    for (const date of input.dates) {
      const adaptedRule = findRule(
        rules,
        "POST",
        "COMPANY_ADAPTED",
        date,
      );
      const selfRule = findRule(rules, "POST", "SELF_CREATED", date);

      for (const { metric, postType } of metrics) {
        const rule = findRule(rules, metric, postType || "ALL", date);
        const target = rule?.min_per_day ?? 0;
        const platforms = rule?.platforms ?? [...ALL_PLATFORMS];
        const aggregate = !rule || rule.aggregate || platforms.length <= 1;

        if (!aggregate) {
          for (const p of platforms) {
            const agg =
              bag.get(keyOf(brokerId, date, metric, postType, p)) ?? emptyAgg();
            pushRow(brokerId, date, metric, postType, p, target, agg);
          }
          // Rollup platform '' for dashboards: sum counts; target = min * N
          const roll = emptyAgg();
          let allAchieved = platforms.length > 0;
          for (const p of platforms) {
            const agg =
              bag.get(keyOf(brokerId, date, metric, postType, p)) ?? emptyAgg();
            roll.verified += agg.verified;
            roll.inWindow += agg.inWindow;
            roll.pending += agg.pending;
            roll.unavailable += agg.unavailable;
            roll.rejected += agg.rejected;
            const counted =
              metric === "POST" && postType && postType !== "ALL"
                ? agg.inWindow
                : agg.verified;
            if (!(target > 0 && counted >= target)) allAchieved = false;
          }
          const rollTarget = target * platforms.length;
          const rollCounted =
            metric === "POST" && postType && postType !== "ALL"
              ? roll.inWindow
              : roll.verified;
          rows.push({
            broker_id: brokerId,
            local_date: date,
            metric,
            post_type: postType,
            platform: "",
            target: rollTarget,
            verified_count: roll.verified,
            in_window_count: roll.inWindow,
            pending_count: roll.pending,
            unavailable_count: roll.unavailable,
            rejected_count: roll.rejected,
            shortfall: Math.max(0, rollTarget - rollCounted),
            achieved: allAchieved && rollTarget > 0,
            determinable:
              roll.pending + roll.unavailable === 0 ||
              (allAchieved && rollTarget > 0),
          });
        } else {
          const agg =
            bag.get(keyOf(brokerId, date, metric, postType, "")) ?? emptyAgg();
          pushRow(brokerId, date, metric, postType, "", target, agg);
        }
      }

      /**
       * POST tổng (post_type ALL trên score_daily): cộng 2 loại con.
       * Không dùng rule ALL. Đạt chỉ khi từng loại đang khai báo đều đạt
       * (không bù trừ giữa COMPANY_ADAPTED và SELF_CREATED).
       */
      const adaptedDash = rows.find(
        (r) =>
          r.broker_id === brokerId &&
          r.local_date === date &&
          r.metric === "POST" &&
          r.post_type === "COMPANY_ADAPTED" &&
          (r.platform ?? "") === "",
      );
      const selfDash = rows.find(
        (r) =>
          r.broker_id === brokerId &&
          r.local_date === date &&
          r.metric === "POST" &&
          r.post_type === "SELF_CREATED" &&
          (r.platform ?? "") === "",
      );
      const combined = sumAgg(
        bag.get(keyOf(brokerId, date, "POST", "COMPANY_ADAPTED", "")) ??
          emptyAgg(),
        bag.get(keyOf(brokerId, date, "POST", "SELF_CREATED", "")) ??
          emptyAgg(),
      );
      const postTotalTarget =
        (adaptedDash?.target ?? 0) + (selfDash?.target ?? 0);
      const subtypesOk =
        (!adaptedRule || (adaptedDash?.achieved ?? false)) &&
        (!selfRule || (selfDash?.achieved ?? false));
      const postTotalAchieved = postTotalTarget > 0 && subtypesOk;
      const postTotalDeterminable =
        combined.pending + combined.unavailable === 0 || postTotalAchieved;

      rows.push({
        broker_id: brokerId,
        local_date: date,
        metric: "POST",
        post_type: "ALL",
        platform: "",
        target: postTotalTarget,
        verified_count: combined.verified,
        in_window_count: combined.inWindow,
        pending_count: combined.pending,
        unavailable_count: combined.unavailable,
        rejected_count: combined.rejected,
        shortfall: Math.max(
          0,
          (adaptedDash?.shortfall ?? 0) + (selfDash?.shortfall ?? 0),
        ),
        achieved: postTotalAchieved,
        determinable: postTotalDeterminable,
      });
    }
  }

  return rows;
}
