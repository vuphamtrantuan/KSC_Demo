/**
 * Map workbook rows (same layout as Du_lieu_bao_gia.xlsx) to a dataset.
 * Pure: callers convert sheets with `XLSX.utils.sheet_to_json(sheet, { defval: null })`
 * and pass the rows keyed by sheet name.
 */
import { DEFAULT_DATASET } from "./defaultDataset";
import { parseLooseNumber } from "./format";
import type {
  ApartmentUnit,
  PaymentMethod,
  QuotationDataset,
  QuoteIssue,
  ScheduleMilestone,
} from "./types";
import { validateDataset } from "./validation";

export type SheetRows = Record<string, Record<string, unknown>[]>;

export const SHEETS = {
  units: "Bang_gia",
  methods: "PTTT",
  schedule: "Tien_do",
  rules: "Quy_tac",
} as const;

const COL = {
  unitCode: "Mã căn",
  block: "Block",
  floor: "Tầng",
  type: "Loại căn",
  area: "Diện tích m2",
  basePrice: "Giá gốc VND",
  status: "Trạng thái",
  methodCode: "Mã PTTT",
  methodName: "Tên phương thức",
  discount: "Chiết khấu",
  installment: "Đợt",
  days: "Số ngày từ ngày báo giá",
  ratio: "Tỷ lệ",
  ruleName: "Nội dung",
  ruleText: "Quy định mô phỏng",
} as const;

function norm(s: string): string {
  return s.normalize("NFC").trim().toLowerCase();
}

/** Read a column by header name, tolerant of case/whitespace/Unicode form. */
function cell(row: Record<string, unknown>, header: string): unknown {
  if (header in row) return row[header];
  const want = norm(header);
  const key = Object.keys(row).find((k) => norm(k) === want);
  return key === undefined ? null : row[key];
}

function text(v: unknown): string {
  return v == null ? "" : String(v).normalize("NFC").trim();
}

function isBlankRow(row: Record<string, unknown>): boolean {
  return Object.values(row).every((v) => text(v) === "");
}

/**
 * Excel percent cells arrive as fractions (0.02). Text like "2%" or numbers
 * above 1 are read as percent points and converted, with a warning.
 */
function rate(
  v: unknown,
  where: string,
  issues: QuoteIssue[],
): number {
  const n = parseLooseNumber(v);
  if (n == null) {
    issues.push({ severity: "error", message: `${where}: thiếu hoặc sai tỷ lệ «${text(v)}».` });
    return Number.NaN;
  }
  const isPercentText = typeof v === "string" && v.includes("%");
  if (isPercentText || n > 1) {
    if (!isPercentText) {
      issues.push({
        severity: "warning",
        message: `${where}: giá trị ${n} được hiểu là ${n}%.`,
      });
    }
    return n / 100;
  }
  return n;
}

/** Find "dd/mm/yyyy" in the Quy_tac «Ngày đến hạn» rule → ISO date. */
function defaultDateFromRules(rows: Record<string, unknown>[] | undefined): string | null {
  for (const row of rows ?? []) {
    const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text(cell(row, COL.ruleText)));
    if (m && norm(text(cell(row, COL.ruleName))).includes("ngày")) {
      return `${m[3]}-${m[2]}-${m[1]}`;
    }
  }
  return null;
}

/**
 * Build a dataset from workbook rows. Missing sheets are fatal; bad cells
 * become null/NaN and are reported, so the UI can warn instead of crashing.
 */
export function datasetFromSheets(sheets: SheetRows): {
  dataset: QuotationDataset | null;
  issues: QuoteIssue[];
} {
  const missing = [SHEETS.units, SHEETS.methods, SHEETS.schedule].filter(
    (name) => !sheets[name],
  );
  if (missing.length > 0) {
    return {
      dataset: null,
      issues: [
        {
          severity: "error",
          message: `File thiếu sheet: ${missing.join(", ")}.`,
        },
      ],
    };
  }

  const issues: QuoteIssue[] = [];

  const units: ApartmentUnit[] = sheets[SHEETS.units]
    .filter((r) => !isBlankRow(r))
    .map((r) => {
      const floor = parseLooseNumber(cell(r, COL.floor));
      return {
        code: text(cell(r, COL.unitCode)),
        block: text(cell(r, COL.block)),
        floor: floor != null && Number.isInteger(floor) ? floor : null,
        type: text(cell(r, COL.type)),
        area: parseLooseNumber(cell(r, COL.area)),
        basePrice: parseLooseNumber(cell(r, COL.basePrice)),
        status: text(cell(r, COL.status)).toUpperCase(),
      };
    });

  const methods: PaymentMethod[] = sheets[SHEETS.methods]
    .filter((r) => !isBlankRow(r))
    .map((r) => {
      const code = text(cell(r, COL.methodCode));
      return {
        code,
        name: text(cell(r, COL.methodName)),
        discountRate: rate(cell(r, COL.discount), `PTTT ${code}`, issues),
      };
    });

  const schedule: ScheduleMilestone[] = sheets[SHEETS.schedule]
    .filter((r) => !isBlankRow(r))
    .map((r) => {
      const methodCode = text(cell(r, COL.methodCode));
      const installment = parseLooseNumber(cell(r, COL.installment));
      const days = parseLooseNumber(cell(r, COL.days));
      const where = `Tiến độ ${methodCode} · đợt ${installment ?? "?"}`;
      return {
        methodCode,
        installment: installment ?? Number.NaN,
        daysFromQuote: days ?? Number.NaN,
        ratio: rate(cell(r, COL.ratio), where, issues),
      };
    });

  const dataset: QuotationDataset = {
    projectName: DEFAULT_DATASET.projectName,
    defaultQuoteDate:
      defaultDateFromRules(sheets[SHEETS.rules]) ?? DEFAULT_DATASET.defaultQuoteDate,
    units,
    methods,
    schedule,
  };
  return { dataset, issues: [...issues, ...validateDataset(dataset)] };
}
