/**
 * Pure check of the quotation engine (Đề 01). No database, no browser.
 * Run from web/: npx tsx scripts/check-quotation.ts
 *
 * 1. Re-parses SRS/01_Bao_gia/Du_lieu_bao_gia.xlsx (when present) and asserts
 *    the bundled DEFAULT_DATASET matches it exactly.
 * 2. Asserts hand-computed quotations (Quy_tac formulas) for several units,
 *    the rounding rule, live-test edits and invalid-unit / invalid-data cases.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { DEFAULT_DATASET } from "../src/lib/quotation/defaultDataset";
import { datasetFromSheets, type SheetRows } from "../src/lib/quotation/excel";
import { addDays, quoteFor } from "../src/lib/quotation/pricing";
import type { QuotationDataset, QuoteResult } from "../src/lib/quotation/types";
import { validateDataset } from "../src/lib/quotation/validation";

const DATE = DEFAULT_DATASET.defaultQuoteDate;
let passed = 0;

function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

function quote(ds: QuotationDataset, unit: string, method: string, date = DATE): QuoteResult {
  const q = quoteFor(ds, unit, method, date);
  assert.ok(q, `quote ${unit}/${method} exists`);
  return q;
}

function expectSchedule(
  q: QuoteResult,
  finalPrice: number,
  rows: [dueDate: string, amount: number][],
) {
  assert.equal(q.finalPrice, finalPrice, "final price");
  assert.deepEqual(
    q.installments.map((i) => [i.dueDate, i.amount]),
    rows,
    "installments",
  );
  assert.equal(q.total, finalPrice, "total");
  assert.ok(q.reconciled, "reconciled");
  assert.ok(q.valid, `valid (${q.issues.map((i) => i.message).join("; ")})`);
}

console.log("Excel ↔ bundled dataset");
const xlsxPath = path.resolve(process.cwd(), "../SRS/01_Bao_gia/Du_lieu_bao_gia.xlsx");
if (existsSync(xlsxPath)) {
  check("Du_lieu_bao_gia.xlsx parses to DEFAULT_DATASET", () => {
    const wb = XLSX.readFile(xlsxPath);
    const sheets: SheetRows = Object.fromEntries(
      wb.SheetNames.map((n) => [
        n,
        XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[n], { defval: null }),
      ]),
    );
    const { dataset, issues } = datasetFromSheets(sheets);
    assert.deepEqual(issues, []);
    assert.deepEqual(dataset, DEFAULT_DATASET);
  });
} else {
  console.log("  (skip) SRS workbook not found");
}
check("bundled dataset has no validation issue", () => {
  assert.deepEqual(validateDataset(DEFAULT_DATASET), []);
});

console.log("Quotations from Excel data (quote date 09/12/2026)");
check("SIM-GA-0101 · PT01 (0%)", () =>
  expectSchedule(quote(DEFAULT_DATASET, "SIM-GA-0101", "PT01"), 2_350_000_000, [
    ["2026-12-09", 235_000_000],
    ["2027-01-08", 470_000_000],
    ["2027-03-09", 705_000_000],
    ["2027-06-07", 940_000_000],
  ]),
);
check("SIM-GA-0101 · PT02 (2%)", () =>
  expectSchedule(quote(DEFAULT_DATASET, "SIM-GA-0101", "PT02"), 2_303_000_000, [
    ["2026-12-09", 690_900_000],
    ["2027-01-08", 921_200_000],
    ["2027-03-09", 690_900_000],
  ]),
);
check("SIM-GA-0101 · PT03 (4%)", () =>
  expectSchedule(quote(DEFAULT_DATASET, "SIM-GA-0101", "PT03"), 2_256_000_000, [
    ["2026-12-09", 1_128_000_000],
    ["2026-12-24", 1_015_200_000],
    ["2027-03-09", 112_800_000],
  ]),
);
check("SIM-GA-0202 · PT02", () =>
  expectSchedule(quote(DEFAULT_DATASET, "SIM-GA-0202", "PT02"), 3_087_000_000, [
    ["2026-12-09", 926_100_000],
    ["2027-01-08", 1_234_800_000],
    ["2027-03-09", 926_100_000],
  ]),
);
check("SIM-GC-1003 · PT03", () =>
  expectSchedule(quote(DEFAULT_DATASET, "SIM-GC-1003", "PT03"), 4_896_000_000, [
    ["2026-12-09", 2_448_000_000],
    ["2026-12-24", 2_203_200_000],
    ["2027-03-09", 244_800_000],
  ]),
);

console.log("Rounding & dates");
check("odd price: round each đợt, last absorbs difference", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    units: [{ ...DEFAULT_DATASET.units[0], basePrice: 2_345_678_901 }],
  };
  // 2 345 678 901 × 0.98 = 2 298 765 322.98 → 2 298 765 323
  // 30% = 689 629 596.9 → 689 629 597 · 40% = 919 506 129.2 → 919 506 129
  expectSchedule(quote(ds, "SIM-GA-0101", "PT02"), 2_298_765_323, [
    ["2026-12-09", 689_629_597],
    ["2027-01-08", 919_506_129],
    ["2027-03-09", 689_629_597],
  ]);
});
check("leap day and month/year rollover", () => {
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
check("custom quote date shifts every due date", () => {
  const q = quote(DEFAULT_DATASET, "SIM-GA-0101", "PT03", "2027-01-31");
  assert.deepEqual(
    q.installments.map((i) => i.dueDate),
    ["2027-01-31", "2027-02-15", "2027-05-01"],
  );
});

console.log("Live test: edit discount / milestone → recalculated");
check("PT02 discount 2% → 2,5%", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    methods: DEFAULT_DATASET.methods.map((m) =>
      m.code === "PT02" ? { ...m, discountRate: 0.025 } : m,
    ),
  };
  expectSchedule(quote(ds, "SIM-GA-0101", "PT02"), 2_291_250_000, [
    ["2026-12-09", 687_375_000],
    ["2027-01-08", 916_500_000],
    ["2027-03-09", 687_375_000],
  ]);
});
check("PT01 đợt 2: 30 → 45 ngày", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    schedule: DEFAULT_DATASET.schedule.map((s) =>
      s.methodCode === "PT01" && s.installment === 2 ? { ...s, daysFromQuote: 45 } : s,
    ),
  };
  assert.equal(quote(ds, "SIM-GA-0101", "PT01").installments[1].dueDate, "2027-01-23");
});

console.log("Blocked quotations");
check("RESERVED SIM-GA-0303 is not exportable", () => {
  const q = quote(DEFAULT_DATASET, "SIM-GA-0303", "PT01");
  assert.equal(q.valid, false);
  assert.ok(q.issues.some((i) => i.message.includes("RESERVED")));
});
check("SOLD SIM-GB-0703 is not exportable", () => {
  assert.equal(quote(DEFAULT_DATASET, "SIM-GB-0703", "PT02").valid, false);
});
check("missing base price is not exportable", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    units: [{ ...DEFAULT_DATASET.units[0], basePrice: null }],
  };
  assert.equal(quote(ds, "SIM-GA-0101", "PT01").valid, false);
});
check("ratios summing to 95% are rejected, not silently absorbed", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    schedule: DEFAULT_DATASET.schedule.map((s) =>
      s.methodCode === "PT03" && s.installment === 3 ? { ...s, ratio: 0 } : s,
    ),
  };
  const q = quote(ds, "SIM-GA-0101", "PT03");
  assert.equal(q.valid, false);
  assert.equal(q.reconciled, false);
});
check("discount ≥ 100% is rejected", () => {
  const ds: QuotationDataset = {
    ...DEFAULT_DATASET,
    methods: DEFAULT_DATASET.methods.map((m) => ({ ...m, discountRate: 1 })),
  };
  assert.equal(quote(ds, "SIM-GA-0101", "PT01").valid, false);
});
check("invalid quote date is rejected", () => {
  assert.equal(quote(DEFAULT_DATASET, "SIM-GA-0101", "PT01", "2026-02-30").valid, false);
});

console.log(`\n${passed} checks passed.`);
