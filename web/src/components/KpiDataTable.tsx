"use client";

import { useMemo, useState } from "react";
import { pct } from "@/lib/aggregate";
import { withFilters } from "@/lib/filters";
import { SoftLink } from "./SoftLink";

export type MetricBlock = {
  target: number;
  verified: number;
  volumeRate: number | null;
  achievedPeopleDays: number;
  shortPeopleDays: number;
  unverifiedPeopleDays: number;
  determinablePeopleDays?: number;
  pendingCount?: number;
  unavailableCount?: number;
  postNote?: string;
};

export type TableValueMode = "work" | "people";

export type TableRow = {
  id: string;
  title: string;
  subtitle?: string;
  tag?: string;
  metrics: Record<string, MetricBlock>;
  /** @deprecated Prefer workReviewCount / peopleReviewCount. */
  reviewCount?: number;
  /** Cần rà soát theo khối lượng (Công việc hoàn thành). */
  workReviewCount?: number;
  /** Cần rà soát theo NV-ngày (Nhân viên đạt). */
  peopleReviewCount?: number;
  href?: string;
  reason?: string;
};

/** Tổng khối lượng còn thiếu so chỉ tiêu (Công việc hoàn thành). */
export function workShortfall(metrics: Record<string, MetricBlock>): number {
  return Object.values(metrics).reduce(
    (a, c) => a + Math.max(0, (c?.target ?? 0) - (c?.verified ?? 0)),
    0,
  );
}

/** Tổng NV-ngày thiếu chắc (determinable && !achieved) — không gồm chưa XM. */
export function peopleShortfall(metrics: Record<string, MetricBlock>): number {
  return Object.values(metrics).reduce(
    (a, c) => a + (c?.shortPeopleDays ?? 0),
    0,
  );
}

/** Tổng NV-ngày chưa xác minh (báo cáo riêng, không vào mẫu số tỷ lệ đạt). */
export function peopleUnverified(metrics: Record<string, MetricBlock>): number {
  return Object.values(metrics).reduce(
    (a, c) => a + (c?.unverifiedPeopleDays ?? 0),
    0,
  );
}

/**
 * Cột rà soát theo flip:
 * - work = thiếu khối lượng
 * - people = thiếu NV-ngày chắc (chưa XM hiển thị riêng trong ô metric)
 */
function reviewFor(row: TableRow, mode: TableValueMode): number {
  if (mode === "work") {
    if (row.workReviewCount != null) return row.workReviewCount;
    return workShortfall(row.metrics);
  }
  if (row.peopleReviewCount != null) return row.peopleReviewCount;
  return peopleShortfall(row.metrics);
}

type SortKey = "title" | "review" | string; // metric id or title/review

type SortState = {
  key: SortKey;
  dir: "asc" | "desc";
};

/** NV-ngày xác định được (mẫu số tỷ lệ đạt; không gồm chưa XM). */
function peopleDeterminable(cell: MetricBlock | undefined): number {
  if (!cell) return 0;
  if (cell.determinablePeopleDays != null) return cell.determinablePeopleDays;
  return cell.achievedPeopleDays + cell.shortPeopleDays;
}

/**
 * Tỷ lệ đạt = đạt / xác định được.
 * Không bù trừ vượt↔thiếu giữa ngày/người; chưa XM không vào mẫu số.
 */
function peopleAchieveRate(cell: MetricBlock | undefined): number | null {
  if (!cell) return null;
  const det = peopleDeterminable(cell);
  return det > 0 ? cell.achievedPeopleDays / det : null;
}

/** Color tone for a KPI table cell vs target / people-day achieve. */
function cellTone(
  cell: MetricBlock | undefined,
  mode: TableValueMode,
): "ok" | "miss" | "pend" | "" {
  if (!cell) return "";
  if (mode === "people") {
    const short = cell.shortPeopleDays ?? 0;
    const unv = cell.unverifiedPeopleDays ?? 0;
    const det = peopleDeterminable(cell);
    // Thiếu chắc > chưa XM > đạt đủ (kể cả khi vẫn còn ngày chờ XM)
    if (short > 0) return "miss";
    if (unv > 0) return "pend";
    if (det > 0 && (peopleAchieveRate(cell) ?? 0) >= 1) return "ok";
    return "";
  }
  if (cell.target <= 0) return "";
  if ((cell.volumeRate ?? 0) >= 1) {
    if ((cell.pendingCount ?? 0) + (cell.unavailableCount ?? 0) > 0) {
      return "pend";
    }
    return "ok";
  }
  if ((cell.pendingCount ?? 0) + (cell.unavailableCount ?? 0) > 0) {
    return "pend";
  }
  return "miss";
}

function resolveHref(href: string | undefined, query: string) {
  if (!href) return null;
  if (href.includes("?")) return href;
  return withFilters(href, new URLSearchParams(query));
}

function compareRows(
  a: TableRow,
  b: TableRow,
  sort: SortState,
  mode: TableValueMode,
): number {
  const mul = sort.dir === "asc" ? 1 : -1;
  if (sort.key === "title") {
    return mul * a.title.localeCompare(b.title, "vi");
  }
  if (sort.key === "review") {
    return mul * (reviewFor(a, mode) - reviewFor(b, mode));
  }
  const cellA = a.metrics[sort.key];
  const cellB = b.metrics[sort.key];
  const ra =
    mode === "people"
      ? peopleAchieveRate(cellA)
      : (cellA?.volumeRate ?? null);
  const rb =
    mode === "people"
      ? peopleAchieveRate(cellB)
      : (cellB?.volumeRate ?? null);
  const na = ra == null ? -1 : ra;
  const nb = rb == null ? -1 : rb;
  if (na !== nb) return mul * (na - nb);
  return mul * a.title.localeCompare(b.title, "vi");
}

function DataRow({
  row,
  query,
  activeMetrics,
  total,
  valueMode,
}: {
  row: TableRow;
  query: string;
  activeMetrics: string[];
  total?: boolean;
  valueMode: TableValueMode;
}) {
  const baseHref = resolveHref(row.href, query);
  return (
    <tr className={total ? "tot" : undefined}>
      <td className="nm">
        {baseHref ? (
          <SoftLink href={baseHref}>{row.title}</SoftLink>
        ) : (
          <span>{row.title}</span>
        )}
        {row.tag ? <em className="tag">{row.tag}</em> : null}
        {row.subtitle ? <small>{row.subtitle}</small> : null}
        {row.reason ? <small>{row.reason}</small> : null}
      </td>
      {activeMetrics.map((m) => {
        const cell = row.metrics[m];
        const rate =
          valueMode === "people"
            ? pct(peopleAchieveRate(cell))
            : pct(cell?.volumeRate ?? null);
        const tone = cellTone(cell, valueMode);
        const href = baseHref
          ? withFilters(
              baseHref.split("?")[0]!,
              new URLSearchParams(baseHref.split("?")[1] || ""),
              { metrics: m },
            )
          : null;
        const det = peopleDeterminable(cell);
        const unv = cell?.unverifiedPeopleDays ?? 0;
        const sub =
          valueMode === "people"
            ? det > 0
              ? `${cell?.achievedPeopleDays ?? 0}/${det}`
              : unv > 0
                ? "Chưa có ngày xác định"
                : "—"
            : `${cell?.verified ?? 0}/${cell?.target ?? 0}`;
        return (
          <td key={m} className={tone ? `kpi-cell tone-${tone}` : "kpi-cell"}>
            {href ? (
              <SoftLink className="cell-link" href={href}>
                <span className="pct">{rate}</span>
              </SoftLink>
            ) : (
              <span className="pct">{rate}</span>
            )}
            <small className="kpi-cell-ratio">{sub}</small>
            {valueMode === "people" && unv > 0 ? (
              <small className="kpi-cell-unv">Chưa XM {unv}</small>
            ) : null}
          </td>
        );
      })}
      <td>
        <span className={`rv ${reviewFor(row, valueMode) > 0 ? "h" : ""}`}>
          {reviewFor(row, valueMode)}
        </span>
        {valueMode === "people" && peopleUnverified(row.metrics) > 0 ? (
          <small className="kpi-cell-unv">
            Chưa XM {peopleUnverified(row.metrics)}
          </small>
        ) : null}
      </td>
      <td className="go">
        {baseHref ? (
          <SoftLink href={baseHref} aria-label={`Xem ${row.title}`}>
            ›
          </SoftLink>
        ) : (
          ""
        )}
      </td>
    </tr>
  );
}

/**
 * Sortable KPI comparison table (Đối tượng / metrics / Cần rà soát).
 * Total row stays pinned on top.
 */
export function KpiDataTable({
  rows,
  totalRow,
  activeMetrics,
  query,
  valueMode = "work",
}: {
  rows: TableRow[];
  totalRow?: TableRow;
  activeMetrics: string[];
  /** Current URL query string for SoftLink filters. */
  query: string;
  /** work = volumeRate; people = NV-ngày achieve rate. */
  valueMode?: TableValueMode;
}) {
  const [sort, setSort] = useState<SortState>({
    key: "title",
    dir: "asc",
  });

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => compareRows(a, b, sort, valueMode));
    return copy;
  }, [rows, sort, valueMode]);

  function toggle(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : {
            key,
            dir: key === "title" ? "asc" : "desc",
          },
    );
  }

  function sortMark(key: SortKey) {
    if (sort.key !== key) return "";
    return sort.dir === "asc" ? " ↑" : " ↓";
  }

  return (
    <div className="tw" style={{ border: "none", borderRadius: 0 }}>
      <table className="data">
        <thead>
          <tr>
            <th>
              <button
                type="button"
                className="th-sort"
                aria-sort={
                  sort.key === "title"
                    ? sort.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
                onClick={() => toggle("title")}
              >
                Đối tượng{sortMark("title")}
              </button>
            </th>
            {activeMetrics.map((m) => (
              <th key={m}>
                <button
                  type="button"
                  className="th-sort"
                  aria-sort={
                    sort.key === m
                      ? sort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  onClick={() => toggle(m)}
                >
                  {m}
                  {sortMark(m)}
                </button>
              </th>
            ))}
            <th>
              <button
                type="button"
                className="th-sort"
                aria-sort={
                  sort.key === "review"
                    ? sort.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
                onClick={() => toggle("review")}
              >
                {valueMode === "work" ? "Thiếu khối lượng" : "NV chưa đạt"}
                {sortMark("review")}
              </button>
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {totalRow ? (
            <DataRow
              row={totalRow}
              query={query}
              activeMetrics={activeMetrics}
              valueMode={valueMode}
              total
            />
          ) : null}
          {sorted.map((row) => (
            <DataRow
              key={row.id}
              row={row}
              query={query}
              activeMetrics={activeMetrics}
              valueMode={valueMode}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
