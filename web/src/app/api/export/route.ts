import { NextResponse } from "next/server";
import { aggregateEmployee, aggregateScope, pct } from "@/lib/aggregate";
import { getDemoSession } from "@/lib/demoSession";
import { buildAppFilters } from "@/lib/filters";
import { listBrokers, listScores } from "@/lib/queries";
import { getScopeCookie } from "@/lib/scopeCookie.server";

/** GET /api/export?level=company|department|employee&format=csv */
export async function GET(request: Request) {
  const session = await getDemoSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const scope = await getScopeCookie();
  const filters = buildAppFilters(session, scope);
  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level") ?? "company";

  const brokers = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId:
      filters.role === "manager"
        ? filters.departmentId
        : filters.filterDept || undefined,
    brokerId:
      level === "employee"
        ? filters.filterBroker ||
          (filters.role === "broker" ? filters.brokerId : undefined)
        : filters.role === "broker"
          ? filters.brokerId
          : undefined,
    team: filters.team,
    session: filters.session,
  });
  const scores = await listScores(
    brokers.map((b) => b.broker_id),
    { dateFrom: filters.dateFrom, dateTo: filters.dateTo },
  );

  let csv = "";
  if (level === "employee") {
    csv =
      "broker_id,metric,target,verified,in_window,pending,unavailable,shortfall\n";
    for (const b of brokers) {
      const { byMetric } = aggregateEmployee(
        scores.filter((s) => s.broker_id === b.broker_id),
      );
      for (const [metric, row] of byMetric.entries()) {
        csv += `${b.broker_id},${metric},${row.target},${row.verified},${row.inWindow},${row.pending},${row.unavailable},${row.shortfall}\n`;
      }
    }
  } else {
    const { departments, company } = aggregateScope(brokers, scores);
    if (level === "company") {
      csv =
        "scope,metric,target,verified,volume_rate,achieved,short,unverified\n";
      for (const m of ["LIKE", "SHARE", "COMMENT", "POST"]) {
        const row = company.metrics[m];
        csv += `COMPANY,${m},${row.target},${row.verified},${pct(row.volumeRate)},${row.achievedPeopleDays},${row.shortPeopleDays},${row.unverifiedPeopleDays}\n`;
      }
    } else {
      csv =
        "department_id,department_name,metric,target,verified,volume_rate,achieved,short,unverified\n";
      for (const d of departments) {
        for (const m of ["LIKE", "SHARE", "COMMENT", "POST"]) {
          const row = d.metrics[m];
          csv += `${d.department_id},${d.department_name},${m},${row.target},${row.verified},${pct(row.volumeRate)},${row.achievedPeopleDays},${row.shortPeopleDays},${row.unverifiedPeopleDays}\n`;
        }
      }
    }
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kpi_${level}.csv"`,
    },
  });
}
