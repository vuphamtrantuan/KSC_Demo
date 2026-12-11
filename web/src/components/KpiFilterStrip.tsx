"use client";

import { pct } from "@/lib/aggregate";
import type {
  FilterStatBlock,
  PlatformContribution,
} from "@/lib/aggregate";
import { ALL_METRICS } from "@/lib/filters";
import {
  KpiDataTable,
  type TableRow,
} from "./KpiDataTable";
import { KpiFlipSection } from "./KpiFlipSection";
import { MetricIcon } from "./MetricIcon";
import { PlatformSharePie } from "./PlatformSharePie";

export type MetricStatMap = Record<string, FilterStatBlock>;
export type PlatformStatMap = Record<string, PlatformContribution>;

/** Chip: tỷ lệ công việc hoàn thành (verified / target). */
function WorkChipBody({
  title,
  icon,
  stat,
}: {
  title: string;
  icon?: React.ReactNode;
  stat: FilterStatBlock;
}) {
  const done = stat.verified;
  const short = Math.max(0, stat.target - stat.verified);
  const total = done + short || 1;
  const g = (done / total) * 100;
  const r = (short / total) * 100;
  return (
    <>
      <div className="kpi-chip-head">
        {icon ? <span className="kpi-chip-ico">{icon}</span> : null}
        <span className="kpi-chip-title">{title}</span>
      </div>
      <div className="kpi-chip-big">{pct(stat.volumeRate)}</div>
      <div className="kpi-chip-sub">
        {done.toLocaleString("vi-VN")} / {stat.target.toLocaleString("vi-VN")}
      </div>
      <div className="bar kpi-chip-bar">
        <i className="g" style={{ width: `${g}%` }} />
        <i className="r" style={{ width: `${r}%` }} />
      </div>
      <div className="leg leg-compact kpi-chip-leg">
        <span style={{ ["--c" as string]: "#12414D" }}>Hoàn thành</span>
        <span style={{ ["--c" as string]: "#D9541E" }}>Còn thiếu</span>
      </div>
    </>
  );
}

/** Chip: tỷ lệ nhân viên đạt (NV-ngày). */
function PeopleChipBody({
  title,
  icon,
  stat,
}: {
  title: string;
  icon?: React.ReactNode;
  stat: FilterStatBlock;
}) {
  const dat = stat.achievedPeopleDays;
  const thieu = stat.shortPeopleDays;
  const chuaXm = stat.unverifiedPeopleDays;
  const total = dat + thieu + chuaXm || 1;
  const g = (dat / total) * 100;
  const r = (thieu / total) * 100;
  const a = (chuaXm / total) * 100;
  const determinable = dat + thieu;
  const achieveRate = determinable > 0 ? dat / determinable : null;
  return (
    <>
      <div className="kpi-chip-head">
        {icon ? <span className="kpi-chip-ico">{icon}</span> : null}
        <span className="kpi-chip-title">{title}</span>
      </div>
      <div className="kpi-chip-big">{pct(achieveRate)}</div>
      <div className="kpi-chip-sub">
        {determinable > 0
          ? `${dat.toLocaleString("vi-VN")} / ${determinable.toLocaleString("vi-VN")} NV-ngày`
          : "Chưa có NV-ngày xác định"}
      </div>
      <div className="bar kpi-chip-bar">
        <i className="g" style={{ width: `${g}%` }} />
        <i className="r" style={{ width: `${r}%` }} />
        <i className="a" style={{ width: `${a}%` }} />
      </div>
      <div className="leg leg-compact kpi-chip-leg">
        <span style={{ ["--c" as string]: "#12414D" }}>
          Đạt {dat.toLocaleString("vi-VN")}
        </span>
        <span style={{ ["--c" as string]: "#D9541E" }}>
          Thiếu {thieu.toLocaleString("vi-VN")}
        </span>
        <span style={{ ["--c" as string]: "#EBCB7C" }}>
          Chưa Xác Minh {chuaXm.toLocaleString("vi-VN")}
        </span>
      </div>
    </>
  );
}

const EMPTY_METRIC: FilterStatBlock = {
  target: 0,
  verified: 0,
  volumeRate: null,
  pendingCount: 0,
  unavailableCount: 0,
  achievedPeopleDays: 0,
  shortPeopleDays: 0,
  unverifiedPeopleDays: 0,
};

/**
 * KPI dashboard strip: flip (chips ↔ table) for work/people + pie section.
 * Chips / pie are display-only (no metric/platform filter toggles).
 */
export function KpiFilterStrip({
  metricStats,
  platformStats,
  rows,
  totalRow,
  note,
  side,
  evidence,
  showPlatformPie = true,
}: {
  metricStats: MetricStatMap;
  platformStats: PlatformStatMap;
  rows: TableRow[];
  totalRow?: TableRow;
  note?: string;
  /** Review panel — rendered beside the platform pie. */
  side?: React.ReactNode;
  /** Full-width row above the platform/review pair. */
  evidence?: React.ReactNode;
  /** Employee view moves the pie next to Tài khoản công việc. */
  showPlatformPie?: boolean;
}) {
  // Scope is cookie-only; table drill-downs encode patches on SoftLink hrefs.
  const queryKey = "";

  const workChips = (
    <div className="kpi-filter-chips kpi-filter-chips-row">
      {ALL_METRICS.map((m) => {
        const stat = metricStats[m] ?? EMPTY_METRIC;
        return (
          <div key={m} className="kpi-stat-chip kpi-stat-chip-static">
            <WorkChipBody
              title={m}
              icon={<MetricIcon metric={m} size={16} className="" />}
              stat={stat}
            />
          </div>
        );
      })}
    </div>
  );

  const peopleChips = (
    <div className="kpi-filter-chips kpi-filter-chips-row">
      {ALL_METRICS.map((m) => {
        const stat = metricStats[m] ?? EMPTY_METRIC;
        return (
          <div key={`ppl-${m}`} className="kpi-stat-chip kpi-stat-chip-static">
            <PeopleChipBody
              title={m}
              icon={<MetricIcon metric={m} size={16} className="" />}
              stat={stat}
            />
          </div>
        );
      })}
    </div>
  );

  const workTable = (
    <div className="kpi-flip-table">
      <KpiDataTable
        rows={rows}
        totalRow={totalRow}
        activeMetrics={[...ALL_METRICS]}
        query={queryKey}
        valueMode="work"
      />
      {note ? <p className="note">{note}</p> : null}
    </div>
  );

  const peopleTable = (
    <div className="kpi-flip-table">
      <KpiDataTable
        rows={rows}
        totalRow={totalRow}
        activeMetrics={[...ALL_METRICS]}
        query={queryKey}
        valueMode="people"
      />
    </div>
  );

  return (
    <div className="kpi-dashboard">
      <KpiFlipSection title="Công việc hoàn thành" front={workChips} back={workTable} />

      <KpiFlipSection title="Nhân viên đạt" front={peopleChips} back={peopleTable} />

      {evidence ? <div className="kpi-evidence-slot">{evidence}</div> : null}

      {showPlatformPie || side ? (
        <div
          className={`kpi-bottom-row${
            !showPlatformPie && side ? " kpi-layout-side-only" : ""
          }`}
        >
          {showPlatformPie ? (
            <section className="card kpi-platform-section">
              <div className="hd">
                <h2>Đóng góp nền tảng</h2>
              </div>
              <PlatformSharePie platformStats={platformStats} />
            </section>
          ) : null}
          {side ? <aside className="kpi-review-panel side">{side}</aside> : null}
        </div>
      ) : null}
    </div>
  );
}
