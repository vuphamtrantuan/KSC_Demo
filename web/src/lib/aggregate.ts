import { ALL_PLATFORMS } from "./filters";
import type { Rule, ScoreDaily } from "./types";

type Broker = {
  broker_id: string;
  display_name: string;
  department_id: string;
  department_name: string;
  team: string;
};

const METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;

/** Shared shape for metric filter chips (compliance vs rule — volume / chỉ tiêu). */
export type FilterStatBlock = {
  target: number;
  verified: number;
  volumeRate: number | null;
  /** PENDING evidence count (khối lượng chờ XM). */
  pendingCount: number;
  /** UNAVAILABLE evidence count. */
  unavailableCount: number;
  /** NV-ngày đạt chỉ tiêu (chip Báo cáo legend). */
  achievedPeopleDays: number;
  /** NV-ngày xác định được nhưng thiếu chỉ tiêu. */
  shortPeopleDays: number;
  /** NV-ngày còn pending/unavailable (chưa xác minh). */
  unverifiedPeopleDays: number;
};

/**
 * Platform chip stats = đóng góp khối lượng, không so min_per_day từng nền.
 * (Rule aggregate: chỉ tiêu là cộng dồn mọi nền — trừ 1 nền khỏi KPI là báo cáo giả.)
 */
export type PlatformContribution = {
  verified: number;
  pending: number;
  unavailable: number;
  /** verified / tổng verified mọi nền (0..1). */
  shareRate: number | null;
  totalVerified: number;
};

export type PlatformEventInput = {
  interactions: {
    broker_id: string;
    platform: string;
    action: string;
    evidence_status: string;
    local_date: string;
  }[];
  posts: {
    broker_id: string;
    platform: string;
    evidence_status: string;
    local_date: string;
  }[];
};

/**
 * Per-platform contribution rollup for filter chips.
 * Does not compare against min_per_day (that belongs to metric chips only).
 */
export function aggregatePlatforms(
  brokerIds: string[],
  dateFrom: string,
  dateTo: string,
  _rules: Rule[],
  events: PlatformEventInput,
  platforms: string[] = [...ALL_PLATFORMS],
): Record<string, PlatformContribution> {
  const brokerSet = new Set(brokerIds);

  const empty = (): PlatformContribution => ({
    verified: 0,
    pending: 0,
    unavailable: 0,
    shareRate: null,
    totalVerified: 0,
  });

  const out: Record<string, PlatformContribution> = {};
  for (const p of platforms) out[p] = empty();

  if (brokerIds.length === 0) return out;

  const bump = (
    platform: string,
    status: string,
    isPrimaryMetric: boolean,
  ) => {
    if (!platforms.includes(platform)) return;
    if (!isPrimaryMetric) return;
    const row = out[platform];
    if (!row) return;
    if (status === "VERIFIED") row.verified += 1;
    else if (status === "PENDING") row.pending += 1;
    else if (status === "UNAVAILABLE") row.unavailable += 1;
  };

  for (const ev of events.interactions) {
    if (!brokerSet.has(ev.broker_id)) continue;
    if (ev.local_date < dateFrom || ev.local_date > dateTo) continue;
    const ok =
      ev.action === "LIKE" ||
      ev.action === "SHARE" ||
      ev.action === "COMMENT";
    bump(ev.platform, ev.evidence_status, ok);
  }

  for (const post of events.posts) {
    if (!brokerSet.has(post.broker_id)) continue;
    if (post.local_date < dateFrom || post.local_date > dateTo) continue;
    bump(post.platform, post.evidence_status, true);
  }

  const totalVerified = platforms.reduce(
    (a, p) => a + (out[p]?.verified ?? 0),
    0,
  );
  for (const p of platforms) {
    const row = out[p]!;
    row.totalVerified = totalVerified;
    row.shareRate = totalVerified === 0 ? null : row.verified / totalVerified;
  }

  return out;
}

function isPrimary(row: ScoreDaily) {
  // Rollup rows only (platform '' = cộng dồn / dashboard)
  if ((row.platform ?? "") !== "") return false;
  if (row.metric === "POST") return row.post_type === "ALL";
  return row.post_type === "" || row.post_type == null;
}

/**
 * Aggregate score rows for one employee across the selected period.
 */
export function aggregateEmployee(scores: ScoreDaily[]) {
  const byMetric = new Map<
    string,
    {
      target: number;
      verified: number;
      inWindow: number;
      pending: number;
      unavailable: number;
      shortfall: number;
      daysAchieved: number;
      daysDeterminable: number;
      /** Days with pending/unavailable and not yet achieved. */
      daysUnverified: number;
    }
  >();

  for (const m of METRICS) {
    byMetric.set(m, {
      target: 0,
      verified: 0,
      inWindow: 0,
      pending: 0,
      unavailable: 0,
      shortfall: 0,
      daysAchieved: 0,
      daysDeterminable: 0,
      daysUnverified: 0,
    });
  }

  for (const row of scores.filter(isPrimary)) {
    const cur = byMetric.get(row.metric);
    if (!cur) continue;
    cur.target += row.target;
    cur.verified += row.verified_count;
    cur.inWindow += row.in_window_count;
    cur.pending += row.pending_count;
    cur.unavailable += row.unavailable_count;
    cur.shortfall += row.shortfall;
    if (row.determinable) cur.daysDeterminable += 1;
    if (row.achieved) cur.daysAchieved += 1;
    if (
      row.pending_count + row.unavailable_count > 0 &&
      !row.achieved
    ) {
      cur.daysUnverified += 1;
    }
  }

  const postSplit = {
    adapted: scores.filter(
      (s) =>
        s.metric === "POST" &&
        s.post_type === "COMPANY_ADAPTED" &&
        (s.platform ?? "") === "",
    ),
    self: scores.filter(
      (s) =>
        s.metric === "POST" &&
        s.post_type === "SELF_CREATED" &&
        (s.platform ?? "") === "",
    ),
  };

  return { byMetric, postSplit };
}

/**
 * Department / company rollups from employee-day score rows.
 */
export function aggregateScope(
  brokers: Broker[],
  scores: ScoreDaily[],
) {
  const brokerMap = new Map(brokers.map((b) => [b.broker_id, b]));
  const deptIds = Array.from(new Set(brokers.map((b) => b.department_id)));

  function forBrokers(ids: string[]) {
    const set = new Set(ids);
    const rows = scores.filter((s) => set.has(s.broker_id) && isPrimary(s));
    const metrics: Record<
      string,
      {
        target: number;
        verified: number;
        volumeRate: number | null;
        achievedPeopleDays: number;
        shortPeopleDays: number;
        unverifiedPeopleDays: number;
        determinablePeopleDays: number;
        pendingCount: number;
        unavailableCount: number;
      }
    > = {};

    for (const m of METRICS) {
      const mRows = rows.filter((r) => r.metric === m);
      const target = mRows.reduce((a, r) => a + r.target, 0);
      const verified = mRows.reduce((a, r) => a + r.verified_count, 0);
      const achievedPeopleDays = mRows.filter((r) => r.achieved).length;
      const unverifiedPeopleDays = mRows.filter(
        (r) => r.pending_count + r.unavailable_count > 0 && !r.achieved,
      ).length;
      const determinablePeopleDays = mRows.filter((r) => r.determinable).length;
      const shortPeopleDays = mRows.filter(
        (r) => r.determinable && !r.achieved,
      ).length;
      const pendingCount = mRows.reduce((a, r) => a + r.pending_count, 0);
      const unavailableCount = mRows.reduce(
        (a, r) => a + r.unavailable_count,
        0,
      );
      metrics[m] = {
        target,
        verified,
        volumeRate: target === 0 ? null : verified / target,
        achievedPeopleDays,
        shortPeopleDays,
        unverifiedPeopleDays,
        determinablePeopleDays,
        pendingCount,
        unavailableCount,
      };
    }

    /** NV-ngày: thiếu chỉ tiêu xác định được, hoặc còn minh chứng chờ/không XM. */
    const reviewList = Array.from(
      new Set(
        rows
          .filter(
            (r) =>
              (!r.achieved && r.determinable) ||
              r.pending_count > 0 ||
              r.unavailable_count > 0,
          )
          .map((r) => r.broker_id),
      ),
    )
      .map((id) => brokerMap.get(id)!)
      .filter(Boolean);

    /** Công việc: thiếu khối lượng vs chỉ tiêu, hoặc còn minh chứng chờ/không XM. */
    const workReviewList = Array.from(
      new Set(
        rows
          .filter(
            (r) =>
              (r.target > 0 && r.verified_count < r.target) ||
              r.pending_count > 0 ||
              r.unavailable_count > 0,
          )
          .map((r) => r.broker_id),
      ),
    )
      .map((id) => brokerMap.get(id)!)
      .filter(Boolean);

    return { metrics, reviewList, workReviewList };
  }

  const departments = deptIds.map((id) => {
    const members = brokers.filter((b) => b.department_id === id);
    return {
      department_id: id,
      department_name: members[0]?.department_name ?? id,
      memberCount: members.length,
      ...forBrokers(members.map((m) => m.broker_id)),
    };
  });

  const company = forBrokers(brokers.map((b) => b.broker_id));
  return { departments, company };
}

export function pct(n: number | null) {
  if (n === null || Number.isNaN(n)) return "N/A";
  return `${Math.round(n * 1000) / 10}%`;
}
