import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { EmployeeKpiPanel } from "@/components/EmployeeKpiPanel";
import { KpiFrame } from "@/components/KpiFrame";
import { SoftLink } from "@/components/SoftLink";
import {
  aggregateEmployee,
  aggregatePlatforms,
  aggregateScope,
  pct,
} from "@/lib/aggregate";
import { ALL_PLATFORMS, withFilters } from "@/lib/filters";
import { requireScreen } from "@/lib/guard";
import { mediaUrlForFile, resolveRecordImageSrc } from "@/lib/imagesRef";
import { timed } from "@/lib/dbTiming";
import { fetchByBrokerChunks } from "@/lib/pagedQuery";
import { listBrokers, listRules } from "@/lib/queries";
import { getScopedScores } from "@/lib/scopedScores";
import { createServerClient } from "@/lib/supabase/server";
import { resolveTaskDate } from "@/lib/timeWindow";
import type { Broker, Rule, ScoreDaily } from "@/lib/types";

/**
 * Full-width mix of submissions waiting for review vs records that cannot be verified.
 */
function EvidenceMixRow({
  pending,
  unavailable,
  href,
}: {
  pending: number;
  unavailable: number;
  href: string;
}) {
  const total = pending + unavailable;
  const pendingPct = total > 0 ? Math.round((pending / total) * 100) : 0;
  const unavailablePct = total > 0 ? 100 - pendingPct : 0;

  return (
    <section className="card kpi-evidence-row">
      <div className="kpi-evidence-head">
        <h2>Số lượng tồn đọng.</h2>
        <SoftLink className="lk kpi-evidence-link" href={href}>
          Hàng đợi duyệt ›
        </SoftLink>
      </div>
      <div
        className="bar kpi-evidence-bar"
        role="img"
        aria-label={`Chờ duyệt ${pending} (${pendingPct}%), không thể xác minh ${unavailable} (${unavailablePct}%)`}
      >
        <i className="a" style={{ width: `${pendingPct}%` }} title="Chờ duyệt" />
        <i
          className="u"
          style={{ width: `${unavailablePct}%` }}
          title="Không thể xác minh"
        />
      </div>
      <div className="leg kpi-evidence-leg">
        <span style={{ ["--c" as string]: "var(--pend)" }}>
          Chờ duyệt (PENDING) <b>{pending.toLocaleString("vi-VN")}</b>
          {total > 0 ? ` · ${pendingPct}%` : ""}
        </span>
        <span style={{ ["--c" as string]: "#8a9a9e" }}>
          Không thể xác minh <b>{unavailable.toLocaleString("vi-VN")}</b>
          {total > 0 ? ` · ${unavailablePct}%` : ""}
        </span>
      </div>
    </section>
  );
}

/** Load period events for platform pie (paginated — avoid PostgREST 1000-row cap). */
async function loadPlatformEvents(
  brokerIds: string[],
  dateFrom: string,
  dateTo: string,
) {
  if (brokerIds.length === 0) {
    return {
      interactions: [] as {
        broker_id: string;
        platform: string;
        action: string;
        evidence_status: string;
        local_date: string;
      }[],
      posts: [] as {
        broker_id: string;
        platform: string;
        evidence_status: string;
        local_date: string;
      }[],
    };
  }

  const supabase = createServerClient();
  const [interactions, posts] = await Promise.all([
    fetchByBrokerChunks<{
      broker_id: string;
      platform: string;
      action: string;
      evidence_status: string;
      local_date: string;
    }>(
      supabase,
      "interaction_events",
      "broker_id, platform, action, evidence_status, local_date",
      brokerIds,
      (q) => q.gte("local_date", dateFrom).lte("local_date", dateTo),
    ),
    fetchByBrokerChunks<{
      broker_id: string;
      platform: string;
      evidence_status: string;
      local_date: string;
    }>(
      supabase,
      "post_events",
      "broker_id, platform, evidence_status, local_date",
      brokerIds,
      (q) => q.gte("local_date", dateFrom).lte("local_date", dateTo),
    ),
  ]);
  return { interactions, posts };
}

function buildPlatformStats(
  brokerIds: string[],
  dateFrom: string,
  dateTo: string,
  rules: Rule[],
  events: Awaited<ReturnType<typeof loadPlatformEvents>>,
) {
  return aggregatePlatforms(
    brokerIds,
    dateFrom,
    dateTo,
    rules,
    events,
    [...ALL_PLATFORMS],
  );
}

type Mode = "company" | "department" | "employee";

/**
 * Unified KPI monitor — UI mode follows filterDept / broker in avi_scope cookie.
 */
export default async function MonitorPage() {
  const filters = await requireScreen("monitor");

  // Mode from scope cookie. Role still scopes data (manager→dept, broker→self)
  // without redirecting — so "Xóa lọc" / clear chips can stick.
  const mode: Mode =
    filters.role === "broker" || filters.filterBroker
      ? "employee"
      : filters.filterDept || filters.role === "manager"
        ? "department"
        : "company";

  const crumbRole =
    filters.role === "broker"
      ? "Nhân viên"
      : filters.role === "manager"
        ? "Trưởng phòng"
        : "Ban điều hành";

  // —— Employee mode ——
  if (mode === "employee") {
    const selected =
      filters.role === "broker"
        ? filters.brokerId
        : filters.filterBroker || filters.brokerId;

    const broker =
      (
        await listBrokers({
          brokerId: selected,
          session: filters.session,
        })
      )[0] ?? null;

    if (!broker) {
      return (
        <AppShell
          title="Giám sát KPI"
          crumb={`${crumbRole} › Giám sát KPI`}
          active="monitor"
          role={filters.role}
          brokerId={filters.brokerId}
          departmentId={filters.departmentId}
          showFilters={false}
        >
          <p>Không tìm thấy môi giới trong phạm vi quyền.</p>
        </AppShell>
      );
    }

    const scores = (await getScopedScores([broker.broker_id], {
      ...filters,
      platforms: [...ALL_PLATFORMS],
    })) as ScoreDaily[];

    const taskDate = resolveTaskDate(filters.dateFrom, filters.dateTo);
    const supabase = createServerClient();
    const emptyEvents = Promise.resolve({ data: [] as Record<string, unknown>[] });
    const emptySubs = Promise.resolve({
      data: [] as Record<string, unknown>[],
    });
    const [
      { data: accounts },
      { data: companyPosts },
      rules,
      { data: interactions },
      { data: posts },
      { data: submissions },
      platformEvents,
    ] = await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .eq("broker_id", broker.broker_id)
        .order("account_id"),
      supabase
        .from("company_posts")
        .select(
          "company_post_id, assigned_date, platform, topic, post_url, allow_like, allow_share, allow_comment, allow_adapt, approval",
        )
        .eq("approval", "APPROVED")
        .order("assigned_date", { ascending: false })
        .order("company_post_id"),
      listRules(),
      taskDate
        ? supabase
            .from("interaction_events")
            .select(
              "event_id, account_id, platform, company_post_id, action, occurred_at, evidence_status, evidence_url, source, local_date",
            )
            .eq("broker_id", broker.broker_id)
            .eq("local_date", taskDate)
            .order("occurred_at", { ascending: false })
        : emptyEvents,
      taskDate
        ? supabase
            .from("post_events")
            .select(
              "post_id, account_id, platform, company_post_id, post_type, occurred_at, evidence_status, post_url, source, local_date",
            )
            .eq("broker_id", broker.broker_id)
            .eq("local_date", taskDate)
            .order("occurred_at", { ascending: false })
        : emptyEvents,
      taskDate
        ? supabase
            .from("evidence_submissions")
            .select("submission_id, image_file, submitted_url")
            .eq("broker_id", broker.broker_id)
            .eq("task_date", taskDate)
        : emptySubs,
      loadPlatformEvents(
        [broker.broker_id],
        filters.dateFrom,
        filters.dateTo,
      ),
    ]);

    const { byMetric } = aggregateEmployee(scores);
    const employeeMetrics: Record<
      string,
      {
        target: number;
        verified: number;
        volumeRate: number | null;
        achievedPeopleDays: number;
        shortPeopleDays: number;
        unverifiedPeopleDays: number;
        determinablePeopleDays?: number;
        pendingCount?: number;
        unavailableCount?: number;
      }
    > = {};
    for (const m of ["LIKE", "SHARE", "COMMENT", "POST"] as const) {
      const row = byMetric.get(m)!;
      const shortPeopleDays = Math.max(
        0,
        row.daysDeterminable - row.daysAchieved,
      );
      employeeMetrics[m] = {
        target: row.target,
        verified: row.verified,
        volumeRate: row.target === 0 ? null : row.verified / row.target,
        achievedPeopleDays: row.daysAchieved,
        shortPeopleDays,
        unverifiedPeopleDays: row.daysUnverified,
        determinablePeopleDays: row.daysDeterminable,
        pendingCount: row.pending,
        unavailableCount: row.unavailable,
      };
    }
    const employeePlatformStats = buildPlatformStats(
      [broker.broker_id],
      filters.dateFrom,
      filters.dateTo,
      rules,
      platformEvents,
    );
    const workGap = Object.values(employeeMetrics).reduce(
      (a, c) => a + Math.max(0, c.target - c.verified),
      0,
    );
    const peopleGap = Object.values(employeeMetrics).reduce(
      (a, c) => a + c.shortPeopleDays,
      0,
    );

    /** Overlay submission image filenames onto EV-/PV- activity rows. */
    const imageByActivityId = new Map<string, string>();
    for (const s of submissions ?? []) {
      const sid = String(s.submission_id ?? "");
      const file = s.image_file ? String(s.image_file) : "";
      if (!sid || !file) continue;
      const media = mediaUrlForFile(file);
      if (!media) continue;
      imageByActivityId.set(`EV-${sid}`, media);
      imageByActivityId.set(`PV-${sid}`, media);
    }

    const resolveMediaUrl = (
      activityId: string,
      kind: "interaction" | "post",
      raw: string | null | undefined,
    ): string => {
      const fromUpload = imageByActivityId.get(activityId);
      if (fromUpload) return fromUpload;
      return resolveRecordImageSrc({
        kind,
        id: activityId,
        url: raw ? String(raw) : null,
      });
    };

    const taskEvidence = [
      ...(interactions ?? []).map((r) => {
        const id = String(r.event_id);
        return {
          id,
          metric: String(r.action ?? ""),
          postType: "",
          platform: String(r.platform ?? ""),
          status: String(r.evidence_status ?? ""),
          accountId: String(r.account_id ?? ""),
          url: resolveMediaUrl(id, "interaction", r.evidence_url as string | null),
          occurredAt: String(r.occurred_at ?? ""),
          companyPostId: r.company_post_id ? String(r.company_post_id) : null,
          source: r.source ? String(r.source) : null,
        };
      }),
      ...(posts ?? []).map((r) => {
        const id = String(r.post_id);
        return {
          id,
          metric: "POST",
          postType: String(r.post_type ?? ""),
          platform: String(r.platform ?? ""),
          status: String(r.evidence_status ?? ""),
          accountId: String(r.account_id ?? ""),
          url: resolveMediaUrl(id, "post", r.post_url as string | null),
          occurredAt: String(r.occurred_at ?? ""),
          companyPostId: r.company_post_id ? String(r.company_post_id) : null,
          source: r.source ? String(r.source) : null,
        };
      }),
    ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    return (
      <AppShell
        title={`${broker.broker_id} · ${broker.display_name}`}
        crumb={`${crumbRole} › ${broker.department_name} › ${broker.broker_id}`}
        active="monitor"
        role={filters.role}
        brokerId={filters.brokerId}
          departmentId={filters.departmentId}
        exportLevel="employee"
        showPlatformFilter={false}
      >
        <KpiFrame
          metrics={employeeMetrics}
          platformStats={employeePlatformStats}
          showPlatformPie={false}
          tableTitle="Tổng hợp kỳ · công việc hoàn thành"
          tableHint={`${broker.display_name} · ${filters.dateFrom} → ${filters.dateTo}`}
          rows={[
            {
              id: broker.broker_id,
              title: broker.display_name,
              subtitle: `${broker.broker_id} · ${broker.team}`,
              tag: broker.pilot ? "Pilot" : undefined,
              metrics: employeeMetrics,
              workReviewCount: workGap,
              peopleReviewCount: peopleGap,
              reviewCount: peopleGap > 0 ? 1 : 0,
            },
          ]}
        />
        <Suspense fallback={null}>
          <EmployeeKpiPanel
            broker={broker as Broker}
            scores={scores}
            accounts={(accounts ?? []) as {
              account_id: string;
              platform: string;
              like_coverage: string;
              share_coverage: string;
              comment_coverage: string;
              post_coverage: string;
            }[]}
            role={filters.role}
            rules={rules}
            taskDate={taskDate}
            taskEvidence={taskEvidence}
            platformStats={employeePlatformStats}
            companyPosts={(companyPosts ?? []).map((p) => ({
              company_post_id: String(p.company_post_id),
              assigned_date: String(p.assigned_date ?? ""),
              platform: String(p.platform ?? ""),
              topic: String(p.topic ?? ""),
              post_url: String(p.post_url ?? ""),
              allow_like: !!p.allow_like,
              allow_share: !!p.allow_share,
              allow_comment: !!p.allow_comment,
              allow_adapt: !!p.allow_adapt,
            }))}
          />
        </Suspense>
      </AppShell>
    );
  }

  // —— Company / department modes ——
  // Manager always locked to own phòng (ignore filterDept from other depts)
  const departmentId =
    filters.role === "manager"
      ? filters.departmentId
      : filters.filterDept || undefined;

  const brokers = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId,
    team: filters.team,
    session: filters.session,
  });
  const brokerIds = brokers.map((b) => b.broker_id);
  // KPI chỉ tiêu luôn đủ nền theo rule (aggregate). Không trừ Zalo khỏi mẫu số.
  const scoreFilters = {
    ...filters,
    platforms: [...ALL_PLATFORMS],
  };
  // KPI from precomputed score_daily; pie uses a separate paginated event pass
  // (cannot derive platform share from rollup platform='' score rows).
  const [scores, rules, platformEvents] = await Promise.all([
    timed(
      "monitor.getScopedScores",
      () => getScopedScores(brokerIds, scoreFilters) as Promise<ScoreDaily[]>,
    ),
    listRules(),
    timed("monitor.loadPlatformEvents", () =>
      loadPlatformEvents(brokerIds, filters.dateFrom, filters.dateTo),
    ),
  ]);
  const { departments, company } = aggregateScope(brokers, scores);
  const platformStats = buildPlatformStats(
    brokerIds,
    filters.dateFrom,
    filters.dateTo,
    rules,
    platformEvents,
  );

  if (mode === "department") {
    const rows = brokers.map((b) => {
      const { byMetric } = aggregateEmployee(
        scores.filter((s) => s.broker_id === b.broker_id),
      );
      const metrics: Record<
        string,
        {
          target: number;
          verified: number;
          volumeRate: number | null;
          achievedPeopleDays: number;
          shortPeopleDays: number;
          unverifiedPeopleDays: number;
          determinablePeopleDays?: number;
          pendingCount?: number;
          unavailableCount?: number;
        }
      > = {};
      for (const m of ["LIKE", "SHARE", "COMMENT", "POST"] as const) {
        const row = byMetric.get(m)!;
        const shortPeopleDays = Math.max(
          0,
          row.daysDeterminable - row.daysAchieved,
        );
        metrics[m] = {
          target: row.target,
          verified: row.verified,
          volumeRate: row.target === 0 ? null : row.verified / row.target,
          achievedPeopleDays: row.daysAchieved,
          shortPeopleDays,
          unverifiedPeopleDays: row.daysUnverified,
          determinablePeopleDays: row.daysDeterminable,
          pendingCount: row.pending,
          unavailableCount: row.unavailable,
        };
      }
      const workGap = Object.values(metrics).reduce(
        (a, c) => a + Math.max(0, c.target - c.verified),
        0,
      );
      /** Chỉ đếm ngày thiếu chắc — chưa XM báo riêng trong ô. */
      const peopleGap = Object.values(metrics).reduce(
        (a, c) => a + c.shortPeopleDays,
        0,
      );
      return {
        id: b.broker_id,
        title: b.display_name,
        subtitle: `${b.broker_id} · ${b.team}`,
        tag: b.pilot ? "Pilot" : undefined,
        metrics,
        workReviewCount: workGap,
        peopleReviewCount: peopleGap,
        reviewCount: peopleGap > 0 ? 1 : 0,
        href: withFilters("/monitor", undefined, {
          broker: b.broker_id,
          filterDept: b.department_id,
          team: b.team,
        }),
      };
    });

    const title =
      departments.length === 1
        ? departments[0].department_name
        : "Phòng kinh doanh";

    return (
      <AppShell
        title={title}
        crumb={`${crumbRole} › ${title}`}
        active="monitor"
        role={filters.role}
        brokerId={filters.brokerId}
          departmentId={filters.departmentId}
        exportLevel="department"
        showPlatformFilter={false}
      >
        <KpiFrame
          metrics={company.metrics}
          platformStats={platformStats}
          tableTitle="Nhân viên trong phạm vi · công việc hoàn thành"
          tableHint={`${brokers.length} nhân viên trong phạm vi lọc`}
          rows={rows}
          totalRow={{
            id: "DEPT",
            title: "Tổng phòng (phạm vi lọc)",
            metrics: company.metrics,
            workReviewCount: rows.reduce(
              (a, r) => a + (r.workReviewCount ?? 0),
              0,
            ),
            peopleReviewCount: rows.reduce(
              (a, r) => a + (r.peopleReviewCount ?? 0),
              0,
            ),
            reviewCount: rows.filter((r) => (r.peopleReviewCount ?? 0) > 0)
              .length,
          }}
          side={
            <div className="card">
              <h2>Cần rà soát</h2>
              <p className="sub">
                {
                  rows.filter(
                    (r) =>
                      (r.peopleReviewCount ?? 0) > 0 ||
                      Object.values(r.metrics).some(
                        (c) => (c.unverifiedPeopleDays ?? 0) > 0,
                      ),
                  ).length
                }{" "}
                nhân viên
              </p>
              <ul className="al">
                {rows
                  .filter(
                    (r) =>
                      (r.peopleReviewCount ?? 0) > 0 ||
                      Object.values(r.metrics).some(
                        (c) => (c.unverifiedPeopleDays ?? 0) > 0,
                      ),
                  )
                  .slice(0, 12)
                  .map((r) => {
                    const like = r.metrics.LIKE;
                    const det =
                      like?.determinablePeopleDays ??
                      (like?.achievedPeopleDays ?? 0) +
                        (like?.shortPeopleDays ?? 0);
                    const peopleRate =
                      det > 0 && like
                        ? like.achievedPeopleDays / det
                        : null;
                    return (
                      <li key={r.id}>
                        {r.href ? (
                          <SoftLink href={r.href} className="al-link">
                            <span>{r.title}</span>
                            <b>{pct(peopleRate)}</b>
                          </SoftLink>
                        ) : (
                          <>
                            <span>{r.title}</span>
                            <b>{pct(peopleRate)}</b>
                          </>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          }
        />
      </AppShell>
    );
  }

  // company mode
  const deptRows = departments.map((d) => {
    const workGap = Object.values(d.metrics).reduce(
      (a, c) => a + Math.max(0, c.target - c.verified),
      0,
    );
    const peopleGap = Object.values(d.metrics).reduce(
      (a, c) => a + c.shortPeopleDays,
      0,
    );
    return {
      id: d.department_id,
      title: d.department_name,
      subtitle: `${d.department_id} · ${d.memberCount} nhân viên`,
      tag: filters.pilotOnly ? "Pilot" : undefined,
      metrics: d.metrics,
      workReviewCount: workGap,
      peopleReviewCount: peopleGap,
      reviewCount: d.reviewList.length,
      href: withFilters("/monitor", undefined, {
        filterDept: d.department_id,
        // Clear lower drill-downs so Phòng filter fills and mode stays department.
        team: null,
        broker: null,
      }),
    };
  });

  const supabase = createServerClient();
  const [{ count: pending }, { count: unavailable }] = await Promise.all([
    supabase
      .from("evidence_submissions")
      .select("*", { count: "exact", head: true })
      .eq("status", "PENDING"),
    supabase
      .from("interaction_events")
      .select("*", { count: "exact", head: true })
      .eq("evidence_status", "UNAVAILABLE"),
  ]);

  return (
    <AppShell
      title="Toàn hệ thống"
      crumb={`${crumbRole} › Toàn hệ thống`}
      active="monitor"
      role={filters.role}
      brokerId={filters.brokerId}
          departmentId={filters.departmentId}
      exportLevel="company"
      showPlatformFilter={false}
    >
      <KpiFrame
        metrics={company.metrics}
        platformStats={platformStats}
        tableTitle={`So sánh ${departments.length} phòng · công việc hoàn thành`}
        tableHint={`${departments.length} phòng trong phạm vi lọc`}
        rows={deptRows}
        totalRow={{
          id: "ALL",
          title: "Toàn hệ thống",
          metrics: company.metrics,
          workReviewCount: deptRows.reduce(
            (a, r) => a + (r.workReviewCount ?? 0),
            0,
          ),
          peopleReviewCount: deptRows.reduce(
            (a, r) => a + (r.peopleReviewCount ?? 0),
            0,
          ),
          reviewCount: departments.reduce((a, d) => a + d.reviewList.length, 0),
        }}
        evidence={
          <EvidenceMixRow
            pending={pending ?? 0}
            unavailable={unavailable ?? 0}
            href="/queue"
          />
        }
        side={
            <div className="card">
              <h2>Quy định hiệu lực</h2>
              <ul className="al">
                {rules.map((r) => (
                  <li key={r.rule_id}>
                    <span>
                      {r.metric}
                      {r.post_type === "COMPANY_ADAPTED"
                        ? " chế biến"
                        : r.post_type === "SELF_CREATED"
                          ? " tự phát triển"
                          : ""}
                    </span>
                    <b>
                      ≥ {r.min_per_day}
                      {r.window_start
                        ? ` · ${r.window_start}–${r.window_end}`
                        : " / ngày"}
                    </b>
                  </li>
                ))}
              </ul>
              <SoftLink
                className="lk"
                href={withFilters("/catalog", undefined, { tab: "rules" })}
              >
                Xem danh mục quy định ›
              </SoftLink>
              <SoftLink
                className="lk"
                href={withFilters("/catalog", undefined, { tab: "brokers" })}
              >
                Danh mục môi giới / TK / bài CTY ›
              </SoftLink>
            </div>
        }
      />
    </AppShell>
  );
}
