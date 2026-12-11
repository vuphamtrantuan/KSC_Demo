"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DailyTaskList } from "./DailyTaskList";
import { SoftLink } from "./SoftLink";
import { MetricIcon } from "./MetricIcon";
import { PlatformSharePie } from "./PlatformSharePie";
import { buildDailyTasks, type TaskEvidenceItem } from "@/lib/dailyTasks";
import type { PlatformContribution } from "@/lib/aggregate";
import { withFilters } from "@/lib/filters";
import { readScopeCookieClient } from "@/lib/scopeCookie";
import { findRule } from "@/lib/scoring";
import type { Broker, DemoRole, Rule, ScoreDaily } from "@/lib/types";
import { resolveTaskDate } from "@/lib/timeWindow";
import type {
  AccountOption,
  CompanyPostOption,
} from "./SubmitForm";

type DayTone = "ok" | "miss" | "pend" | "empty";

type MetricSpec = {
  key: string;
  metric: string;
  postType: string;
  label: string;
};

const DAY_METRICS: MetricSpec[] = [
  { key: "LIKE", metric: "LIKE", postType: "", label: "LIKE" },
  { key: "SHARE", metric: "SHARE", postType: "", label: "SHARE" },
  { key: "COMMENT", metric: "COMMENT", postType: "", label: "COMMENT" },
  {
    key: "POST_ADAPTED",
    metric: "POST",
    postType: "COMPANY_ADAPTED",
    label: "POST chế biến",
  },
  {
    key: "POST_SELF",
    metric: "POST",
    postType: "SELF_CREATED",
    label: "POST tự phát triển",
  },
];

type AccountRow = {
  account_id: string;
  platform: string;
  like_coverage: string;
  share_coverage: string;
  comment_coverage: string;
  post_coverage: string;
};

type AccessTone = "full" | "manual" | "denied" | "unknown";

/** Map account coverage codes → status tone for permission dots. */
function accessTone(raw: string): AccessTone {
  const v = (raw || "").trim().toUpperCase();
  if (v === "NO_ACCESS" || v === "DENIED") return "denied";
  if (v === "MANUAL_REVIEW" || v === "MANUAL") return "manual";
  if (v.startsWith("FULL") || v === "OK" || v === "ALLOWED") return "full";
  return "unknown";
}

function accessTitle(raw: string): string {
  const tone = accessTone(raw);
  if (tone === "full") return `${raw || "FULL"} — đủ quyền`;
  if (tone === "manual") return `${raw || "MANUAL_REVIEW"} — cần duyệt tay`;
  if (tone === "denied") return `${raw || "NO_ACCESS"} — không quyền`;
  return raw || "—";
}

/** Colored permission status dot. */
function AccessDot({ value }: { value: string }) {
  const tone = accessTone(value);
  return (
    <span
      className={`access-dot tone-${tone}`}
      title={accessTitle(value)}
      aria-label={accessTitle(value)}
    />
  );
}

/** Inclusive YYYY-MM-DD range as UTC noon dates. */
function eachYmd(from: string, to: string): string[] {
  const out: string[] = [];
  const a = new Date(`${from}T12:00:00Z`);
  const b = new Date(`${to}T12:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) {
    return out;
  }
  for (let d = new Date(a); d <= b; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Compact chip label: 07/12 */
function chipLabel(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
}

function formatDayLabel(ymd: string): string {
  try {
    const d = new Date(`${ymd}T12:00:00Z`);
    return d.toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return ymd;
  }
}

function pickScore(
  scores: ScoreDaily[],
  date: string,
  metric: string,
  postType: string,
): ScoreDaily | undefined {
  return scores.find(
    (s) =>
      s.local_date === date &&
      s.metric === metric &&
      (s.post_type ?? "") === postType &&
      (s.platform ?? "") === "",
  );
}

type DayMetricView = {
  target: number;
  verified_count: number;
  in_window_count: number;
  pending_count: number;
  unavailable_count: number;
  achieved: boolean;
};

/**
 * Score row for the day, or the live rule with zero counts when that day
 * was not rolled up yet. Matches the checklist, which still warns "Thiếu".
 */
function resolveDayMetric(
  scores: ScoreDaily[],
  rules: Rule[],
  date: string,
  metric: string,
  postType: string,
): DayMetricView | undefined {
  const found = pickScore(scores, date, metric, postType);
  if (found && found.target > 0) return found;
  const rule = findRule(rules, metric, postType || "ALL", date);
  if (rule && rule.min_per_day > 0 && !found) {
    return {
      target: rule.min_per_day,
      verified_count: 0,
      in_window_count: 0,
      pending_count: 0,
      unavailable_count: 0,
      achieved: false,
    };
  }
  return found;
}

/** Day-level rollup tone across tracked metrics. */
function dayTone(scores: ScoreDaily[], rules: Rule[], date: string): DayTone {
  const rows = DAY_METRICS.map((m) =>
    resolveDayMetric(scores, rules, date, m.metric, m.postType),
  ).filter((s): s is DayMetricView => !!s && s.target > 0);

  if (rows.length === 0) {
    const any = scores.some(
      (s) => s.local_date === date && (s.platform ?? "") === "",
    );
    return any ? "ok" : "empty";
  }

  const allAchieved = rows.every((s) => s.achieved);
  if (allAchieved) return "ok";

  const pendingish = rows.reduce(
    (a, s) => a + s.pending_count + s.unavailable_count,
    0,
  );
  if (pendingish > 0) return "pend";
  return "miss";
}

/** POST subtypes: achievement counts in-window posts only. */
function usesWindowCount(metric: string, postType: string): boolean {
  return (
    metric === "POST" &&
    (postType === "COMPANY_ADAPTED" || postType === "SELF_CREATED")
  );
}

/** Verified posts that landed outside the rule window. */
function lateCount(score: DayMetricView): number {
  return Math.max(0, score.verified_count - score.in_window_count);
}

function windowLabel(rules: Rule[], metric: string, postType: string): string {
  const rule = rules.find((r) => {
    if (r.metric !== metric) return false;
    if (metric === "POST") return (r.post_type ?? "") === postType;
    return !r.post_type;
  });
  if (!rule?.window_start || !rule.window_end) return "";
  if (rule.window_start === "00:00" && rule.window_end === "24:00") return "";
  return `${rule.window_start}–${rule.window_end}`;
}

function metricResult(
  score: DayMetricView | undefined,
  metric: string,
  postType: string,
): {
  label: string;
  cls: string;
} {
  if (!score || score.target <= 0) {
    return { label: "—", cls: "" };
  }
  if (score.pending_count + score.unavailable_count > 0 && !score.achieved) {
    return { label: "Chờ duyệt", cls: "status-pend" };
  }
  if (score.achieved) return { label: "Đạt", cls: "status-ok" };

  const timed = usesWindowCount(metric, postType);
  const late = timed ? lateCount(score) : 0;

  // Đủ số bài XM nhưng ngoài khung → Sai giờ (không gọi là Thiếu).
  if (timed && late > 0 && score.verified_count >= score.target) {
    return { label: "Sai giờ", cls: "status-late" };
  }

  // Chưa đủ bài đã XM (kể cả khi có một phần sai giờ) → Thiếu / không nộp đủ.
  return { label: "Thiếu", cls: "status-miss" };
}

/**
 * Employee KPI: daily checklist + personal calendar + day metric detail.
 */
export function EmployeeKpiPanel({
  broker,
  scores,
  accounts,
  role,
  searchParams: _searchParamsProp,
  rules = [],
  taskDate,
  taskEvidence = [],
  companyPosts = [],
  platformStats = {},
}: {
  broker: Broker;
  scores: ScoreDaily[];
  accounts: AccountRow[];
  role: DemoRole;
  /** Kept for call-site compat; client reads live URL via useSearchParams. */
  searchParams?: URLSearchParams | Record<string, string>;
  rules?: Rule[];
  /** Working day for checklist — today (VN) clamped to filter range. */
  taskDate?: string;
  /** Activity rows for taskDate (expand list under each checklist item). */
  taskEvidence?: TaskEvidenceItem[];
  companyPosts?: CompanyPostOption[];
  /** Period platform share — shown beside Tài khoản công việc. */
  platformStats?: Record<string, PlatformContribution>;
}) {
  const scoreDates = useMemo(
    () => Array.from(new Set(scores.map((s) => s.local_date))).sort(),
    [scores],
  );
  // Period comes from avi_scope (server already scoped scores); fall back to score span.
  const scope = readScopeCookieClient();
  const dateFrom = scope.dateFrom || scoreDates[0] || "2026-12-07";
  const dateTo =
    scope.dateTo || scoreDates[scoreDates.length - 1] || "2026-12-09";
  const day =
    taskDate ||
    resolveTaskDate(dateFrom, dateTo) ||
    scoreDates[scoreDates.length - 1] ||
    "";

  const rangeDays = useMemo(
    () => eachYmd(dateFrom, dateTo),
    [dateFrom, dateTo],
  );

  const defaultSelected = useMemo(() => {
    if (day && rangeDays.includes(day)) return day;
    const withScore = [...scoreDates].reverse().find((d) =>
      rangeDays.includes(d),
    );
    return withScore || rangeDays[rangeDays.length - 1] || dateTo;
  }, [day, rangeDays, scoreDates, dateTo]);

  const [selectedDate, setSelectedDate] = useState(defaultSelected);

  // Keep selection valid when filter range changes.
  const activeDate = rangeDays.includes(selectedDate)
    ? selectedDate
    : defaultSelected;

  const tasks = day ? buildDailyTasks(rules, scores, day) : [];

  const recordsHref = withFilters("/records", undefined, {
    broker: broker.broker_id,
    dateFrom: activeDate,
    dateTo: activeDate,
  });

  return (
    <>
      <div className="card kpi-personal">
        <div className="hd">
          <h2>KPI cá nhân</h2>
        </div>

        <div className="kpi-cal" aria-label="Lịch KPI cá nhân">
          <div className="kpi-cal-strip" role="list">
            {rangeDays.map((ymd) => {
              const tone = dayTone(scores, rules, ymd);
              const selected = ymd === activeDate;
              return (
                <button
                  key={ymd}
                  type="button"
                  role="listitem"
                  className={`kpi-cal-day tone-${tone} ${selected ? "selected" : ""}`}
                  aria-pressed={selected}
                  aria-label={`${ymd} — ${tone}`}
                  title={ymd}
                  onClick={() => setSelectedDate(ymd)}
                >
                  <span className="kpi-cal-num">{chipLabel(ymd)}</span>
                </button>
              );
            })}
          </div>
          <div className="kpi-cal-legend">
            <span className="kpi-cal-leg">
              <i className="kpi-cal-leg-swatch tone-ok" aria-hidden />
              Đạt
            </span>
            <span className="kpi-cal-leg">
              <i className="kpi-cal-leg-swatch tone-miss" aria-hidden />
              Thiếu
            </span>
            <span className="kpi-cal-leg">
              <i className="kpi-cal-leg-swatch tone-pend" aria-hidden />
              Chờ / chưa XM
            </span>
            <span className="kpi-cal-leg">
              <i className="kpi-cal-leg-swatch tone-empty" aria-hidden />
              Không có dữ liệu
            </span>
          </div>
        </div>

        {activeDate ? (
          <div className="kpi-day-detail">
            <div className="kpi-day-detail-hd">
              <div>
                <h3>{formatDayLabel(activeDate)}</h3>
                <small>{activeDate}</small>
              </div>
              <SoftLink className="lk" href={recordsHref}>
                Xem bản ghi ngày này →
              </SoftLink>
            </div>
            <div className="tw" style={{ border: "none" }}>
              <table className="data kpi-day-detail-table">
                <thead>
                  <tr>
                    <th>Loại</th>
                    <th>Chỉ tiêu</th>
                    <th>Đã XM</th>
                    <th>Sai giờ</th>
                    <th>Còn thiếu</th>
                    <th>Chờ duyệt</th>
                    <th>Không thể XM</th>
                    <th>Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {DAY_METRICS.map((m) => {
                    const score = resolveDayMetric(
                      scores,
                      rules,
                      activeDate,
                      m.metric,
                      m.postType,
                    );
                    const timed = usesWindowCount(m.metric, m.postType);
                    const win = windowLabel(rules, m.metric, m.postType);
                    const result = metricResult(score, m.metric, m.postType);
                    const late = score && timed ? lateCount(score) : 0;
                    // Sai giờ (đủ XM ngoài khung): không ghi Còn thiếu.
                    // Thiếu: chưa đủ số bài đã XM.
                    let shortfall = 0;
                    if (score) {
                      if (
                        timed &&
                        late > 0 &&
                        score.verified_count >= score.target
                      ) {
                        shortfall = 0;
                      } else if (timed) {
                        shortfall = Math.max(
                          0,
                          score.target - score.verified_count,
                        );
                      } else {
                        shortfall = Math.max(
                          0,
                          score.target - score.verified_count,
                        );
                      }
                    }
                    const isLate =
                      timed &&
                      late > 0 &&
                      !!score &&
                      score.verified_count >= score.target &&
                      !score.achieved;
                    return (
                      <tr
                        key={m.key}
                        className={isLate ? "kpi-row-window-miss" : undefined}
                      >
                        <td className="nm">
                          <span className="kpi-metric-label">
                            <MetricIcon
                              metric={m.metric}
                              size={14}
                              className="kpi-chip-ico"
                            />
                            {m.label}
                          </span>
                          {win ? (
                            <small className="kpi-metric-window">
                              Khung {win}
                            </small>
                          ) : null}
                        </td>
                        <td>{score?.target ?? "—"}</td>
                        <td>{score?.verified_count ?? "—"}</td>
                        <td>
                          {score ? (timed ? late : "—") : "—"}
                        </td>
                        <td>{score ? shortfall : "—"}</td>
                        <td>{score?.pending_count ?? "—"}</td>
                        <td>{score?.unavailable_count ?? "—"}</td>
                        <td className={result.cls}>{result.label}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>

      {day ? (
        <div style={{ marginTop: 16 }}>
          <DailyTaskList
            date={day}
            tasks={tasks}
            evidence={taskEvidence}
            showSubmit={role === "broker"}
            brokerId={broker.broker_id}
            companyPosts={companyPosts}
            accounts={accounts.map(
              (a): AccountOption => ({
                account_id: a.account_id,
                platform: a.platform,
              }),
            )}
          />
        </div>
      ) : null}

      <div className="employee-platform-accounts-row">
        <section className="card kpi-platform-section">
          <div className="hd">
            <h2>Đóng góp nền tảng</h2>
          </div>
          <PlatformSharePie platformStats={platformStats} />
        </section>
        <div className="card employee-accounts-card">
          <div className="hd">
            <h2>Tài khoản công việc ({accounts.length})</h2>
            <small className="access-legend">
              <span className="access-dot tone-full" aria-hidden /> Đủ quyền
              <span className="access-dot tone-manual" aria-hidden /> Manual
              review
              <span className="access-dot tone-denied" aria-hidden /> No access
            </small>
          </div>
          <div className="tw" style={{ border: "none" }}>
            <table className="data" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Nền tảng</th>
                  <th className="access-col">LIKE</th>
                  <th className="access-col">SHARE</th>
                  <th className="access-col">COMMENT</th>
                  <th className="access-col">POST</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.account_id}>
                    <td>{a.account_id}</td>
                    <td>{a.platform}</td>
                    <td className="access-col">
                      <AccessDot value={a.like_coverage} />
                    </td>
                    <td className="access-col">
                      <AccessDot value={a.share_coverage} />
                    </td>
                    <td className="access-col">
                      <AccessDot value={a.comment_coverage} />
                    </td>
                    <td className="access-col">
                      <AccessDot value={a.post_coverage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Liên kết nhanh</h2>
        <Link
          className="lk"
          href={withFilters("/records", undefined, {
            broker: broker.broker_id,
          })}
        >
          Bản ghi chứng cứ ›
        </Link>
      </div>
    </>
  );
}
