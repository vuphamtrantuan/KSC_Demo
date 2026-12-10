import { NextResponse } from "next/server";
import { aggregateEmployee, aggregateScope, pct } from "@/lib/aggregate";
import { listBrokers, listScores } from "@/lib/queries";

/** GET /api/export?level=company|department|employee&pilot=1 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level") ?? "company";
  const pilotOnly = (searchParams.get("pilot") ?? "1") === "1";
  const dateFrom = searchParams.get("dateFrom") ?? "2026-12-07";
  const dateTo = searchParams.get("dateTo") ?? "2026-12-09";
  const brokerId = searchParams.get("broker") ?? undefined;

  const brokers = await listBrokers({
    pilotOnly,
    brokerId: level === "employee" ? brokerId : undefined,
  });
  const scores = await listScores(
    brokers.map((b) => b.broker_id),
    { dateFrom, dateTo },
  );

  let csv = "";
  if (level === "employee") {
    csv = "broker_id,metric,target,verified,in_window,pending,unavailable,shortfall\n";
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
      csv = "scope,metric,target,verified,volume_rate,achieved,short,unverified\n";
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
