/**
 * KPI report builders for CSV / Excel export (FR-09).
 * Rows follow the current monitor grain + avi_scope filters; column names
 * use snake_case like Du_lieu_giam_sat_20_200.xlsx.
 */
import * as XLSX from "xlsx";
import {
  aggregateEmployee,
  aggregateScope,
  pct,
} from "./aggregate";
import type { AppFilters } from "./filters";
import type { Broker, ScoreDaily } from "./types";

export type ExportLevel = "company" | "department" | "employee";

const PRIMARY_METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;

/** Employee UI / FR-07 POST split (not the ALL rollup). */
const EMPLOYEE_POST_TYPES = ["COMPANY_ADAPTED", "SELF_CREATED"] as const;

export type ExportBundle = {
  level: ExportLevel;
  /** Reserved (not written to file). Filters only select KPI rows. */
  filters: Record<string, string | number>[];
  /** KPI data rows for CSV / Excel. */
  kpi: Record<string, string | number | boolean | null>[];
  filenameBase: string;
};

function activeMetrics(filters: AppFilters): string[] {
  const wanted = new Set(filters.metrics.map((m) => m.toUpperCase()));
  const list = PRIMARY_METRICS.filter((m) => wanted.has(m));
  return list.length ? [...list] : [...PRIMARY_METRICS];
}

function volumeRate(verified: number, target: number): number | null {
  return target === 0 ? null : verified / target;
}

function rateCell(n: number | null): string {
  return pct(n);
}

/** Inclusive YYYY-MM-DD range. */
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

/**
 * Build KPI rows for the current filter scope and export level.
 * Filters select the dataset; they are not written as a separate sheet.
 */
export function buildExportBundle(input: {
  level: ExportLevel;
  filters: AppFilters;
  brokers: Broker[];
  scores: ScoreDaily[];
}): ExportBundle {
  const { level, filters, brokers, scores } = input;
  const metrics = activeMetrics(filters);
  const filenameBase = `kpi_${level}_${filters.dateFrom}_${filters.dateTo}`;

  if (level === "employee") {
    return {
      level,
      filters: [],
      kpi: buildEmployeeRows(brokers, scores, metrics, filters),
      filenameBase,
    };
  }

  return {
    level,
    filters: [],
    kpi: buildScopeRows(level, brokers, scores, metrics),
    filenameBase,
  };
}

/** Full scope-row schema so CSV/XLSX headers stay complete across row types. */
const SCOPE_COLUMNS = [
  "scope_type",
  "scope_id",
  "scope_name",
  "member_count",
  "department_id",
  "department_name",
  "team",
  "pilot",
  "metric",
  "post_type",
  "target",
  "verified",
  "in_window",
  "volume_rate",
  "volume_rate_raw",
  "achieved_people_days",
  "short_people_days",
  "unverified_people_days",
  "determinable_people_days",
  "pending_count",
  "unavailable_count",
  "work_shortfall",
] as const;

type ScopeRow = Record<(typeof SCOPE_COLUMNS)[number], string | number | boolean | null>;

function scopeRow(
  partial: Partial<ScopeRow> &
    Pick<
      ScopeRow,
      | "scope_type"
      | "scope_id"
      | "scope_name"
      | "member_count"
      | "metric"
      | "target"
      | "verified"
    >,
): ScopeRow {
  return {
    scope_type: partial.scope_type,
    scope_id: partial.scope_id,
    scope_name: partial.scope_name,
    member_count: partial.member_count,
    department_id: partial.department_id ?? "",
    department_name: partial.department_name ?? "",
    team: partial.team ?? "",
    pilot: partial.pilot ?? "",
    metric: partial.metric,
    post_type: partial.post_type ?? "",
    target: partial.target,
    verified: partial.verified,
    in_window: partial.in_window ?? null,
    volume_rate: partial.volume_rate ?? "",
    volume_rate_raw: partial.volume_rate_raw ?? null,
    achieved_people_days: partial.achieved_people_days ?? 0,
    short_people_days: partial.short_people_days ?? 0,
    unverified_people_days: partial.unverified_people_days ?? 0,
    determinable_people_days: partial.determinable_people_days ?? 0,
    pending_count: partial.pending_count ?? 0,
    unavailable_count: partial.unavailable_count ?? 0,
    work_shortfall: partial.work_shortfall ?? 0,
  };
}

/**
 * Company / department: one row per object × metric (UI totals + SRS FR-08).
 */
function buildScopeRows(
  level: ExportLevel,
  brokers: Broker[],
  scores: ScoreDaily[],
  metrics: string[],
): Record<string, string | number | boolean | null>[] {
  const { departments, company } = aggregateScope(brokers, scores);
  const rows: ScopeRow[] = [];

  function pushMetricRows(
    scopeType: string,
    scopeId: string,
    scopeName: string,
    memberCount: number,
    block: (typeof company)["metrics"],
  ) {
    for (const m of metrics) {
      const cell = block[m];
      if (!cell) continue;
      const workShortfall = Math.max(0, cell.target - cell.verified);
      rows.push(
        scopeRow({
          scope_type: scopeType,
          scope_id: scopeId,
          scope_name: scopeName,
          member_count: memberCount,
          department_id: scopeType === "DEPARTMENT" ? scopeId : "",
          department_name: scopeType === "DEPARTMENT" ? scopeName : "",
          metric: m,
          post_type: m === "POST" ? "ALL" : "",
          target: cell.target,
          verified: cell.verified,
          volume_rate: rateCell(cell.volumeRate),
          volume_rate_raw: cell.volumeRate,
          achieved_people_days: cell.achievedPeopleDays,
          short_people_days: cell.shortPeopleDays,
          unverified_people_days: cell.unverifiedPeopleDays,
          determinable_people_days: cell.determinablePeopleDays,
          pending_count: cell.pendingCount,
          unavailable_count: cell.unavailableCount,
          work_shortfall: workShortfall,
        }),
      );
    }
  }

  if (level === "company") {
    pushMetricRows(
      "COMPANY",
      "ALL",
      "Toàn hệ thống",
      brokers.length,
      company.metrics,
    );
    for (const d of departments) {
      pushMetricRows(
        "DEPARTMENT",
        d.department_id,
        d.department_name,
        d.memberCount,
        d.metrics,
      );
    }
    return rows;
  }

  // department level: total + each broker (matches monitor table grain)
  pushMetricRows(
    "DEPARTMENT",
    brokers[0]?.department_id ?? "DEPT",
    brokers[0]?.department_name ?? "Tổng phòng",
    brokers.length,
    company.metrics,
  );

  for (const b of brokers) {
    const { byMetric } = aggregateEmployee(
      scores.filter((s) => s.broker_id === b.broker_id),
    );
    for (const m of metrics) {
      const row = byMetric.get(m);
      if (!row) continue;
      const shortPeopleDays = Math.max(
        0,
        row.daysDeterminable - row.daysAchieved,
      );
      const vol = volumeRate(row.verified, row.target);
      rows.push(
        scopeRow({
          scope_type: "BROKER",
          scope_id: b.broker_id,
          scope_name: b.display_name,
          member_count: 1,
          department_id: b.department_id,
          department_name: b.department_name,
          team: b.team,
          pilot: b.pilot ? 1 : 0,
          metric: m,
          post_type: m === "POST" ? "ALL" : "",
          target: row.target,
          verified: row.verified,
          in_window: row.inWindow,
          volume_rate: rateCell(vol),
          volume_rate_raw: vol,
          achieved_people_days: row.daysAchieved,
          short_people_days: shortPeopleDays,
          unverified_people_days: row.daysUnverified,
          determinable_people_days: row.daysDeterminable,
          pending_count: row.pending,
          unavailable_count: row.unavailable,
          work_shortfall: Math.max(0, row.target - row.verified),
        }),
      );
    }
  }

  return rows;
}

/**
 * Employee: one row per day × metric (POST split per FR-07 / EmployeeKpiPanel).
 */
function buildEmployeeRows(
  brokers: Broker[],
  scores: ScoreDaily[],
  metrics: string[],
  filters: AppFilters,
): Record<string, string | number | boolean | null>[] {
  const dates = eachYmd(filters.dateFrom, filters.dateTo);
  const rows: Record<string, string | number | boolean | null>[] = [];

  for (const b of brokers) {
    const mine = scores.filter((s) => s.broker_id === b.broker_id);
    for (const date of dates) {
      for (const m of metrics) {
        if (m === "POST") {
          for (const postType of EMPLOYEE_POST_TYPES) {
            const s = pickScore(mine, date, "POST", postType);
            rows.push({
              broker_id: b.broker_id,
              display_name: b.display_name,
              department_id: b.department_id,
              department_name: b.department_name,
              team: b.team,
              pilot: b.pilot ? 1 : 0,
              local_date: date,
              metric: "POST",
              post_type: postType,
              target: s?.target ?? 0,
              verified_count: s?.verified_count ?? 0,
              in_window_count: s?.in_window_count ?? 0,
              pending_count: s?.pending_count ?? 0,
              unavailable_count: s?.unavailable_count ?? 0,
              rejected_count: s?.rejected_count ?? 0,
              shortfall: s?.shortfall ?? 0,
              achieved: s?.achieved ? 1 : 0,
              determinable: s?.determinable ? 1 : 0,
            });
          }
          continue;
        }

        const s = pickScore(mine, date, m, "");
        rows.push({
          broker_id: b.broker_id,
          display_name: b.display_name,
          department_id: b.department_id,
          department_name: b.department_name,
          team: b.team,
          pilot: b.pilot ? 1 : 0,
          local_date: date,
          metric: m,
          post_type: "",
          target: s?.target ?? 0,
          verified_count: s?.verified_count ?? 0,
          in_window_count: s?.in_window_count ?? 0,
          pending_count: s?.pending_count ?? 0,
          unavailable_count: s?.unavailable_count ?? 0,
          rejected_count: s?.rejected_count ?? 0,
          shortfall: s?.shortfall ?? 0,
          achieved: s?.achieved ? 1 : 0,
          determinable: s?.determinable ? 1 : 0,
        });
      }
    }
  }

  return rows;
}

/**
 * Collect CSV/XLSX headers in first-seen order across all rows.
 * Avoids dropping columns that only appear on later row types
 * (e.g. department total then broker detail).
 */
function collectHeaders(
  rows: Record<string, string | number | boolean | null>[],
): string[] {
  const seen = new Set<string>();
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (seen.has(key)) continue;
      seen.add(key);
      headers.push(key);
    }
  }
  return headers;
}

/**
 * Dense copy so every row has every header key (empty string if absent).
 * Keeps SheetJS / CSV from omitting later-only columns.
 */
function densifyRows(
  rows: Record<string, string | number | boolean | null>[],
  headers: string[],
): Record<string, string | number | boolean | null>[] {
  return rows.map((row) => {
    const out: Record<string, string | number | boolean | null> = {};
    for (const h of headers) {
      const v = row[h];
      out[h] = v === undefined ? "" : v;
    }
    return out;
  });
}

/**
 * Single KPI worksheet shared by CSV and XLSX so both formats
 * always carry the same rows, columns, and cell values.
 */
function kpiSheetFromBundle(bundle: ExportBundle): XLSX.WorkSheet {
  if (bundle.kpi.length === 0) {
    return XLSX.utils.json_to_sheet([{ message: "no_data" }]);
  }
  const headers = collectHeaders(bundle.kpi);
  return XLSX.utils.json_to_sheet(densifyRows(bundle.kpi, headers), {
    header: headers,
  });
}

/**
 * Vietnamese Windows Excel uses `;` as the list separator (comma = decimal).
 * Comma-CSV opens as one column and looks "incomplete" vs .xlsx.
 * UTF-8 BOM keeps Vietnamese text readable on double-click.
 */
const CSV_FIELD_SEP = ";";

/**
 * Serialize the same KPI sheet as Excel to CSV (UTF-8 BOM + `;`).
 * Filters only select rows; they are not written as a separate block.
 */
export function bundleToCsv(bundle: ExportBundle): string {
  const sheet = kpiSheetFromBundle(bundle);
  const body = XLSX.utils.sheet_to_csv(sheet, { FS: CSV_FIELD_SEP });
  // sep= tells Excel the delimiter even if regional settings differ.
  return `\uFEFFsep=${CSV_FIELD_SEP}\n${body}`;
}

/** Build .xlsx with a single KPI sheet of filter-scoped data. */
export function bundleToXlsx(bundle: ExportBundle): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, kpiSheetFromBundle(bundle), "KPI");
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return out;
}
