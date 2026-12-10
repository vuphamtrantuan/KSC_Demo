/**
 * Quotation engine — pure functions, no I/O. Rules from sheet `Quy_tac`:
 * - Giá sau ưu đãi = Giá gốc × (1 − chiết khấu); no tax/fee/other promotion.
 * - Số tiền từng đợt = giá sau ưu đãi × tỷ lệ, rounded to the đồng;
 *   the last installment absorbs the rounding difference.
 * - Ngày đến hạn = ngày báo giá + số ngày.
 * - Only AVAILABLE units get a valid quotation.
 * Money math uses BigInt on integer đồng × parts-per-million rates, so results
 * never drift from float error (e.g. 0.98 × 2 350 000 000).
 */
import type {
  ApartmentUnit,
  Installment,
  PaymentMethod,
  QuotationDataset,
  QuoteIssue,
  QuoteResult,
  ScheduleMilestone,
} from "./types";
import {
  PPM,
  isIsoDate,
  milestonesFor,
  toPpm,
  validateMethod,
  validateSchedule,
  validateUnit,
} from "./validation";

/**
 * amount × rate rounded half-up to the đồng.
 * @param amount whole đồng, ≥ 0
 * @param rate fraction (0.3 = 30%), resolved to 1e-6 precision
 */
export function applyRate(amount: number, rate: number): number {
  // Invalid inputs are reported by validation; keep the math total.
  if (!Number.isFinite(amount) || !Number.isFinite(rate)) return 0;
  const scaled = BigInt(Math.round(amount)) * BigInt(toPpm(rate));
  const million = BigInt(PPM);
  return Number((scaled + million / BigInt(2)) / million);
}

/** Price after discount: basePrice × (1 − discountRate), whole đồng. */
export function discountedPrice(basePrice: number, discountRate: number): number {
  return applyRate(basePrice, 1 - discountRate);
}

/** ISO date + N calendar days → ISO date (UTC math, no timezone drift). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Split a price into installments. When ratios sum to exactly 100% the last
 * installment = price − Σ(previous) so the schedule reconciles to the đồng.
 * Otherwise each installment is computed independently and the mismatch
 * surfaces through `reconciled = false` (never silently absorbed).
 */
export function buildInstallments(
  finalPrice: number,
  milestones: ScheduleMilestone[],
  quoteDate: string,
): Installment[] {
  const sumPpm = milestones.reduce((a, m) => a + toPpm(m.ratio), 0);
  const absorbLast = sumPpm === PPM;
  let allocated = 0;
  return milestones.map((m, i) => {
    const isLast = i === milestones.length - 1;
    const amount =
      isLast && absorbLast ? finalPrice - allocated : applyRate(finalPrice, m.ratio);
    allocated += amount;
    return {
      installment: m.installment,
      daysFromQuote: m.daysFromQuote,
      dueDate: isIsoDate(quoteDate) ? addDays(quoteDate, m.daysFromQuote) : "",
      ratio: m.ratio,
      amount,
    };
  });
}

/**
 * Compute one quotation. Always returns a result (so the UI can show why it
 * is invalid); `valid` is false when any `error` issue exists.
 */
export function computeQuote(input: {
  unit: ApartmentUnit;
  method: PaymentMethod;
  milestones: ScheduleMilestone[];
  quoteDate: string;
}): QuoteResult {
  const { unit, method, milestones, quoteDate } = input;
  const issues: QuoteIssue[] = [];
  if (!isIsoDate(quoteDate)) {
    issues.push({ severity: "error", message: "Ngày báo giá không hợp lệ." });
  }
  issues.push(...validateUnit(unit));
  const methodIssues = validateMethod(method);
  issues.push(...methodIssues);
  issues.push(...validateSchedule(method.code, milestones));

  const basePrice =
    unit.basePrice != null && unit.basePrice > 0 ? Math.round(unit.basePrice) : 0;
  const rate = methodIssues.length === 0 ? method.discountRate : 0;
  const finalPrice = discountedPrice(basePrice, rate);
  const installments = buildInstallments(finalPrice, milestones, quoteDate);
  const total = installments.reduce((a, i) => a + i.amount, 0);
  const reconciled = total === finalPrice;
  if (!reconciled && basePrice > 0) {
    issues.push({
      severity: "error",
      message: "Tổng các đợt thanh toán không khớp giá sau ưu đãi.",
    });
  }

  return {
    unit,
    method,
    quoteDate,
    basePrice,
    discountAmount: basePrice - finalPrice,
    finalPrice,
    installments,
    total,
    reconciled,
    issues: dedupeIssues(issues),
    valid: issues.every((i) => i.severity !== "error"),
  };
}

/** Quotation for unit × method codes from a dataset; null when a code is unknown. */
export function quoteFor(
  ds: QuotationDataset,
  unitCode: string,
  methodCode: string,
  quoteDate: string,
): QuoteResult | null {
  const unit = ds.units.find((u) => u.code === unitCode);
  const method = ds.methods.find((m) => m.code === methodCode);
  if (!unit || !method) return null;
  return computeQuote({
    unit,
    method,
    milestones: milestonesFor(ds.schedule, method.code),
    quoteDate,
  });
}

/** Quotations of one unit under every payment method (rule «So sánh»). */
export function compareMethods(
  ds: QuotationDataset,
  unitCode: string,
  quoteDate: string,
): QuoteResult[] {
  return ds.methods
    .map((m) => quoteFor(ds, unitCode, m.code, quoteDate))
    .filter((q): q is QuoteResult => q !== null);
}

function dedupeIssues(issues: QuoteIssue[]): QuoteIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    if (seen.has(i.message)) return false;
    seen.add(i.message);
    return true;
  });
}
