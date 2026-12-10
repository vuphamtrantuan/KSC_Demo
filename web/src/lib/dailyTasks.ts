import { findRule } from "./scoring";
import type { Rule, ScoreDaily } from "./types";

/** Checklist status aligned with evidence decision vocabulary. */
export type DailyTaskStatus =
  | "verified"
  | "pending"
  | "rejected"
  | "unavailable"
  | "late"
  | "short";

export type DailyTask = {
  id: string;
  ruleId: string;
  metric: string;
  postType: string;
  platform: string; // '' when aggregate
  label: string;
  windowHint: string;
  target: number;
  /** Count that counts toward đạt (in-window for timed POST; else verified). */
  done: number;
  /** All verified rows (may include out-of-window for timed POST). */
  verified: number;
  pending: number;
  unavailable: number;
  rejected: number;
  status: DailyTaskStatus;
  /** Short VI label for the status chip / meta line. */
  statusLabel: string;
};

/** One recorded / submitted item under a daily task (from activity logs). */
export type TaskEvidenceItem = {
  id: string;
  metric: string;
  /** '' for LIKE/SHARE/COMMENT; post_type for POST. */
  postType: string;
  platform: string;
  status: string;
  accountId: string;
  url: string | null;
  occurredAt: string;
  companyPostId: string | null;
  source?: string | null;
};

/** Whether an evidence row belongs to a checklist task. */
export function evidenceMatchesTask(
  item: TaskEvidenceItem,
  task: Pick<DailyTask, "metric" | "postType" | "platform">,
): boolean {
  if (item.metric !== task.metric) return false;
  if (task.platform && item.platform !== task.platform) return false;
  if (
    task.metric === "POST" &&
    task.postType &&
    task.postType !== "ALL" &&
    item.postType !== task.postType
  ) {
    return false;
  }
  return true;
}

function metricLabel(metric: string, postType: string): string {
  if (metric === "POST") {
    if (postType === "COMPANY_ADAPTED") return "POST chế biến";
    if (postType === "SELF_CREATED") return "POST tự phát triển";
    if (postType === "ALL") return "POST tổng";
  }
  return metric;
}

/** Timed POST subtypes: đạt chỉ đếm bài trong khung giờ. */
function usesWindowCount(metric: string, postType: string): boolean {
  return (
    metric === "POST" &&
    (postType === "COMPANY_ADAPTED" || postType === "SELF_CREATED")
  );
}

function statusOf(input: {
  target: number;
  done: number;
  verified: number;
  pending: number;
  unavailable: number;
  rejected: number;
  timed: boolean;
}): { status: DailyTaskStatus; statusLabel: string } {
  const { target, done, verified, pending, unavailable, rejected, timed } =
    input;
  // Target is a floor — done may exceed (e.g. 5/2). Extra PENDING still allowed.
  if (target > 0 && done >= target) {
    if (pending > 0) {
      return {
        status: "verified",
        statusLabel: `VERIFIED (đủ căn cứ) · +${pending} chờ duyệt`,
      };
    }
    return { status: "verified", statusLabel: "VERIFIED (đủ căn cứ)" };
  }
  if (pending > 0) {
    return { status: "pending", statusLabel: "PENDING (chờ kiểm tra)" };
  }
  if (rejected > 0) {
    return { status: "rejected", statusLabel: "REJECTED (không hợp lệ)" };
  }
  if (unavailable > 0) {
    return {
      status: "unavailable",
      statusLabel: "UNAVAILABLE (không thể xác minh)",
    };
  }
  // Đủ XM nhưng ngoài khung → Sai giờ (không gọi là Thiếu).
  const late = timed ? Math.max(0, verified - done) : 0;
  if (timed && late > 0 && verified >= target) {
    return {
      status: "late",
      statusLabel: `Sai giờ · ${late} XM ngoài khung`,
    };
  }
  return { status: "short", statusLabel: "Thiếu" };
}

/**
 * Expand active rules into broker daily tasks for one calendar day.
 * aggregate → 1 task; !aggregate → 1 task per platform.
 */
export function buildDailyTasks(
  rules: Rule[],
  scores: ScoreDaily[],
  date: string,
): DailyTask[] {
  const dayScores = scores.filter((s) => s.local_date === date);
  const tasks: DailyTask[] = [];

  // POST tổng = cộng 2 loại con — không tạo task/nộp chứng cứ cho ALL.
  const specs: { metric: string; postType: string }[] = [
    { metric: "LIKE", postType: "" },
    { metric: "SHARE", postType: "" },
    { metric: "COMMENT", postType: "" },
    { metric: "POST", postType: "COMPANY_ADAPTED" },
    { metric: "POST", postType: "SELF_CREATED" },
  ];

  for (const { metric, postType } of specs) {
    const rule = findRule(rules, metric, postType || "ALL", date);
    if (!rule || rule.min_per_day <= 0) continue;
    if (metric === "POST" && postType === "ALL") continue;

    const platforms = rule.platforms?.length
      ? rule.platforms
      : ["Facebook", "TikTok", "YouTube", "Zalo"];
    const aggregate = rule.aggregate !== false || platforms.length <= 1;
    const windowHint =
      rule.window_start && rule.window_end
        ? `${rule.window_start}–${rule.window_end}`
        : "";

    const baseLabel = metricLabel(metric, postType);

    const makeTask = (platform: string): DailyTask => {
      const row = dayScores.find(
        (s) =>
          s.metric === metric &&
          (s.post_type ?? "") === postType &&
          (s.platform ?? "") === platform,
      );
      const target = rule.min_per_day;
      const verified = row?.verified_count ?? 0;
      const timed = usesWindowCount(metric, postType);
      const done = timed ? (row?.in_window_count ?? 0) : verified;
      const pending = row?.pending_count ?? 0;
      const unavailable = row?.unavailable_count ?? 0;
      const rejected = row?.rejected_count ?? 0;
      const { status, statusLabel } = statusOf({
        target,
        done,
        verified,
        pending,
        unavailable,
        rejected,
        timed,
      });

      const platformLabel =
        platform === ""
          ? platforms.length === 4
            ? "mọi nền tảng"
            : platforms.join(", ")
          : platform;

      return {
        id: `${rule.rule_id}:${platform || "ALL"}`,
        ruleId: rule.rule_id,
        metric,
        postType,
        platform,
        label: `${baseLabel} · ${platformLabel}`,
        windowHint,
        target,
        done,
        verified,
        pending,
        unavailable,
        rejected,
        status,
        statusLabel,
      };
    };

    if (aggregate) {
      tasks.push(makeTask(""));
    } else {
      for (const p of platforms) tasks.push(makeTask(p));
    }
  }

  return tasks;
}
