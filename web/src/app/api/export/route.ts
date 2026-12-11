import { NextResponse } from "next/server";
import { getDemoSession } from "@/lib/demoSession";
import {
  bundleToCsv,
  bundleToXlsx,
  buildExportBundle,
  type ExportLevel,
} from "@/lib/exportKpi";
import { timed } from "@/lib/dbTiming";
import { ALL_PLATFORMS, buildAppFilters } from "@/lib/filters";
import { listBrokers } from "@/lib/queries";
import { getScopeCookie } from "@/lib/scopeCookie.server";
import { getScopedScores } from "@/lib/scopedScores";
import type { Broker, ScoreDaily } from "@/lib/types";

/**
 * GET /api/export?level=company|department|employee&format=csv|xlsx
 * Scope (dates, dept, team, broker, metrics, platforms, pilot) comes from
 * avi_scope cookie — same source as the monitor UI.
 */
export async function GET(request: Request) {
  const session = await getDemoSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const scope = await getScopeCookie();
  const filters = buildAppFilters(session, scope);
  const { searchParams } = new URL(request.url);

  const levelRaw = searchParams.get("level") ?? "company";
  const level: ExportLevel =
    levelRaw === "employee" || levelRaw === "department"
      ? levelRaw
      : "company";

  const formatRaw = (searchParams.get("format") ?? "csv").toLowerCase();
  const format = formatRaw === "xlsx" ? "xlsx" : "csv";

  // Same broker scope as /monitor (dept / team / broker / pilot / role).
  const departmentId =
    filters.role === "manager"
      ? filters.departmentId
      : filters.filterDept || undefined;

  let brokers: Broker[];
  if (level === "employee") {
    const selected =
      filters.role === "broker"
        ? filters.brokerId
        : filters.filterBroker || filters.brokerId;
    brokers = selected
      ? ((await listBrokers({
          brokerId: selected,
          session: filters.session,
        })) as Broker[])
      : [];
  } else {
    brokers = (await listBrokers({
      pilotOnly: filters.pilotOnly,
      departmentId,
      team: filters.team,
      session: filters.session,
    })) as Broker[];
  }

  // Same as monitor: KPI denominators stay all-platform (rule aggregate).
  // dateFrom/dateTo/metrics from avi_scope shape the exported KPI rows.
  const scores = (await timed(
    "export.getScopedScores",
    () =>
      getScopedScores(brokers.map((b) => b.broker_id), {
        ...filters,
        platforms: [...ALL_PLATFORMS],
      }) as Promise<ScoreDaily[]>,
  )) as ScoreDaily[];

  const bundle = buildExportBundle({
    level,
    filters,
    brokers,
    scores,
  });

  if (format === "xlsx") {
    const buffer = bundleToXlsx(bundle);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${bundle.filenameBase}.xlsx"`,
      },
    });
  }

  // Uint8Array keeps UTF-8 BOM intact for Excel double-click.
  const csv = Buffer.from(bundleToCsv(bundle), "utf8");
  return new NextResponse(new Uint8Array(csv), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${bundle.filenameBase}.csv"`,
    },
  });
}
