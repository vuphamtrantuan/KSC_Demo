/**
 * Smoke-test: CSV and Excel KPI exports must share the same sheet content.
 * Run: npx tsx scripts/check-export-parity.ts
 */
import * as XLSX from "xlsx";
import {
  buildExportBundle,
  bundleToCsv,
  bundleToXlsx,
  type ExportLevel,
} from "../src/lib/exportKpi";
import type { AppFilters } from "../src/lib/filters";
import type { Broker, ScoreDaily } from "../src/lib/types";

const filters: AppFilters = {
  role: "executive",
  brokerId: "MG001",
  departmentId: "PKD01",
  pilotOnly: true,
  dateFrom: "2026-12-07",
  dateTo: "2026-12-09",
  period: "custom",
  filterDept: "PKD01",
  filterBroker: "MG001",
  team: "Team 01",
  platforms: ["Facebook", "TikTok", "YouTube", "Zalo"],
  metrics: ["LIKE", "SHARE", "COMMENT", "POST"],
  session: { role: "executive", brokerId: "MG001", departmentId: "PKD01" },
};

const brokers: Broker[] = [
  {
    broker_id: "MG001",
    display_name: "MG 001",
    department_id: "PKD01",
    department_name: "PKD 01",
    team: "Team 01",
    pilot: true,
    active: true,
    consent_scope: "WORK",
  },
  {
    broker_id: "MG002",
    display_name: "MG 002",
    department_id: "PKD01",
    department_name: "PKD 01",
    team: "Team 01",
    pilot: true,
    active: true,
    consent_scope: "WORK",
  },
];

/** Build a minimal ScoreDaily row for parity fixtures. */
function score(
  broker_id: string,
  local_date: string,
  metric: string,
  post_type: string,
  verified: number,
): ScoreDaily {
  return {
    broker_id,
    local_date,
    metric,
    post_type,
    platform: "",
    target: 2,
    verified_count: verified,
    in_window_count: verified,
    pending_count: 0,
    unavailable_count: 0,
    rejected_count: 0,
    shortfall: Math.max(0, 2 - verified),
    achieved: verified >= 2,
    determinable: true,
  } as ScoreDaily;
}

const dates = ["2026-12-07", "2026-12-08", "2026-12-09"];
const scores: ScoreDaily[] = [];
for (const b of brokers) {
  for (const d of dates) {
    for (const m of ["LIKE", "SHARE", "COMMENT"] as const) {
      scores.push(score(b.broker_id, d, m, "", 2));
    }
    scores.push(score(b.broker_id, d, "POST", "COMPANY_ADAPTED", 1));
    scores.push(score(b.broker_id, d, "POST", "SELF_CREATED", 1));
    scores.push(score(b.broker_id, d, "POST", "ALL", 2));
  }
}

function parseCsv(csv: string) {
  const text = csv.replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines[0]?.startsWith("sep=")) lines.shift();
  const rows = lines.map((l) => l.split(";"));
  return { headers: rows[0] ?? [], body: rows.slice(1) };
}

function sheetMatrix(buf: Buffer) {
  const wb = XLSX.read(buf, { type: "buffer" });
  const name = wb.SheetNames[0]!;
  const sheet = wb.Sheets[name]!;
  const aoa = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
  }) as unknown[][];
  return {
    sheetName: name,
    headers: (aoa[0] ?? []).map(String),
    body: aoa
      .slice(1)
      .map((r) => r.map((c) => (c == null ? "" : String(c)))),
  };
}

function cellEq(cv: string, xv: string): boolean {
  if (cv === xv) return true;
  if (cv === "" && xv === "") return true;
  const n1 = Number(cv);
  const n2 = Number(xv);
  return !Number.isNaN(n1) && !Number.isNaN(n2) && n1 === n2;
}

let failed = false;
for (const level of ["company", "department", "employee"] as ExportLevel[]) {
  const bundle = buildExportBundle({
    level,
    filters,
    brokers: level === "employee" ? [brokers[0]!] : brokers,
    scores,
  });
  const csvRaw = bundleToCsv(bundle);
  const csv = parseCsv(csvRaw);
  const xlsx = sheetMatrix(bundleToXlsx(bundle));
  const issues: string[] = [];

  if (!csvRaw.includes("sep=;")) issues.push("missing sep=; marker");
  if (csvRaw.charCodeAt(0) !== 0xfeff) issues.push("missing UTF-8 BOM");
  if (xlsx.sheetName !== "KPI") issues.push(`sheet!=${xlsx.sheetName}`);
  if (csv.headers.join("|") !== xlsx.headers.join("|")) {
    issues.push(
      `headers mismatch csv=${csv.headers.length} xlsx=${xlsx.headers.length}`,
    );
  }
  if (csv.body.length !== xlsx.body.length) {
    issues.push(
      `row count csv=${csv.body.length} xlsx=${xlsx.body.length}`,
    );
  }

  const n = Math.min(csv.body.length, xlsx.body.length);
  for (let i = 0; i < n; i++) {
    const ca = csv.body[i]!;
    const xa = xlsx.body[i]!;
    if (ca.length !== xa.length) {
      issues.push(`row ${i} col count`);
      continue;
    }
    for (let c = 0; c < ca.length; c++) {
      if (!cellEq(ca[c] ?? "", xa[c] ?? "")) {
        issues.push(
          `row ${i} col ${c} csv=[${ca[c]}] xlsx=[${xa[c]}]`,
        );
        if (issues.length > 15) break;
      }
    }
    if (issues.length > 15) break;
  }

  if (level === "department") {
    for (const col of [
      "department_id",
      "team",
      "pilot",
      "in_window",
      "scope_type",
    ]) {
      if (!csv.headers.includes(col)) issues.push(`missing col ${col}`);
    }
  }
  if (level === "employee") {
    for (const col of [
      "local_date",
      "metric",
      "post_type",
      "verified_count",
    ]) {
      if (!csv.headers.includes(col)) issues.push(`missing col ${col}`);
    }
  }

  console.log(
    "LEVEL",
    level,
    "kpiRows",
    bundle.kpi.length,
    "cols",
    csv.headers.length,
    "csvRows",
    csv.body.length,
    "xlsxRows",
    xlsx.body.length,
  );
  if (issues.length) {
    failed = true;
    console.log("FAIL", level);
    for (const issue of issues.slice(0, 15)) console.log(" -", issue);
  } else {
    console.log("PASS", level);
  }
}

if (failed) {
  process.exit(1);
}
console.log("ALL PASS");
