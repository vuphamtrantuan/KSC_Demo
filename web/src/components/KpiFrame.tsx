import { Suspense } from "react";
import {
  type FilterStatBlock,
  type PlatformContribution,
} from "@/lib/aggregate";
import { ALL_METRICS } from "@/lib/filters";
import {
  type MetricBlock,
  type TableRow,
} from "./KpiDataTable";
import { KpiFilterStrip } from "./KpiFilterStrip";

export type { MetricBlock, TableRow };

function toFilterStat(block: MetricBlock | undefined): FilterStatBlock {
  return {
    target: block?.target ?? 0,
    verified: block?.verified ?? 0,
    volumeRate: block?.volumeRate ?? null,
    pendingCount: block?.pendingCount ?? 0,
    unavailableCount: block?.unavailableCount ?? 0,
    achievedPeopleDays: block?.achievedPeopleDays ?? 0,
    shortPeopleDays: block?.shortPeopleDays ?? 0,
    unverifiedPeopleDays: block?.unverifiedPeopleDays ?? 0,
  };
}

/**
 * Shared KPI layout: flip strips + platform/review bottom row.
 */
export function KpiFrame({
  metrics,
  platformStats = {},
  tableTitle: _tableTitle,
  tableHint: _tableHint,
  rows,
  totalRow,
  side,
  evidence,
  note,
  showPlatformPie = true,
}: {
  metrics: Record<string, MetricBlock>;
  /** Per-platform contribution (share of volume) — not compliance %. */
  platformStats?: Record<string, PlatformContribution>;
  /** Kept for call-site API compatibility (title lives in flip header). */
  tableTitle: string;
  tableHint: string;
  rows: TableRow[];
  totalRow?: TableRow;
  /** @deprecated ignored — scope is cookie-only */
  searchParams?: URLSearchParams;
  side?: React.ReactNode;
  /** Full-width evidence mix row, above the platform/review pair. */
  evidence?: React.ReactNode;
  note?: string;
  /** When false, omit pie (employee layout places it beside accounts). */
  showPlatformPie?: boolean;
}) {
  const metricStats: Record<string, FilterStatBlock> = {};
  for (const m of ALL_METRICS) {
    metricStats[m] = toFilterStat(metrics[m]);
  }

  return (
    <Suspense
      fallback={<div className="kpi-filter-strip kpi-filter-strip-skel" />}
    >
      <KpiFilterStrip
        metricStats={metricStats}
        platformStats={platformStats}
        rows={rows}
        totalRow={totalRow}
        note={note}
        side={side}
        evidence={evidence}
        showPlatformPie={showPlatformPie}
      />
    </Suspense>
  );
}
