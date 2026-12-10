import { formatPercent } from "./format";
import {
  UNIT_STATUSES,
  type ApartmentUnit,
  type PaymentMethod,
  type QuotationDataset,
  type QuoteIssue,
  type ScheduleMilestone,
  type UnitStatus,
} from "./types";

/** Rates are compared in parts-per-million so 0.1 + 0.2 sums exactly. */
export const PPM = 1_000_000;

/** Fraction → integer parts-per-million (0.025 → 25000). */
export function toPpm(rate: number): number {
  return Math.round(rate * PPM);
}

const STATUS_LABEL: Record<UnitStatus, string> = {
  AVAILABLE: "Còn hàng",
  RESERVED: "Đã giữ chỗ",
  SOLD: "Đã bán",
};

/** Vietnamese label for a status code; unknown codes are returned as-is. */
export function statusLabel(status: string): string {
  return STATUS_LABEL[status as UnitStatus] ?? status;
}

export function isKnownStatus(status: string): status is UnitStatus {
  return (UNIT_STATUSES as string[]).includes(status);
}

/** True for a real calendar date in ISO form "YYYY-MM-DD". */
export function isIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return (
    d.getUTCFullYear() === +m[1] &&
    d.getUTCMonth() === +m[2] - 1 &&
    d.getUTCDate() === +m[3]
  );
}

/** Milestones of one payment method ordered by installment number. */
export function milestonesFor(
  schedule: ScheduleMilestone[],
  methodCode: string,
): ScheduleMilestone[] {
  return schedule
    .filter((m) => m.methodCode === methodCode)
    .sort((a, b) => a.installment - b.installment);
}

/**
 * Can this unit receive a valid quotation?
 * Rule (Quy_tac · Điều kiện): only AVAILABLE; RESERVED/SOLD must warn and not export.
 */
export function validateUnit(unit: ApartmentUnit): QuoteIssue[] {
  const issues: QuoteIssue[] = [];
  if (isKnownStatus(unit.status) && unit.status !== "AVAILABLE") {
    issues.push({
      severity: "error",
      message: `Căn ${unit.code} đang ${unit.status} (${statusLabel(unit.status)}) — không xuất báo giá hợp lệ.`,
    });
  }
  return [...issues, ...validateUnitData(unit)];
}

/** Data-quality checks of a price-list row (independent of sale status). */
export function validateUnitData(unit: ApartmentUnit): QuoteIssue[] {
  const issues: QuoteIssue[] = [];
  const code = unit.code || "(chưa có mã)";
  if (!isKnownStatus(unit.status)) {
    issues.push({
      severity: "error",
      message: `Căn ${code}: trạng thái «${unit.status || "trống"}» không hợp lệ (chỉ AVAILABLE, RESERVED, SOLD).`,
    });
  }
  if (unit.basePrice == null || !(unit.basePrice > 0)) {
    issues.push({
      severity: "error",
      message: `Căn ${code}: thiếu hoặc sai giá gốc.`,
    });
  } else if (!Number.isInteger(unit.basePrice)) {
    issues.push({
      severity: "warning",
      message: `Căn ${code}: giá gốc lẻ dưới 1 đồng, đã làm tròn đến đồng.`,
    });
  }
  if (unit.area == null || !(unit.area > 0)) {
    issues.push({
      severity: "error",
      message: `Căn ${code}: thiếu hoặc sai diện tích.`,
    });
  }
  if (unit.floor == null) {
    issues.push({ severity: "warning", message: `Căn ${code}: thiếu tầng.` });
  }
  if (!unit.block) {
    issues.push({ severity: "warning", message: `Căn ${code}: thiếu block.` });
  }
  if (!unit.type) {
    issues.push({ severity: "warning", message: `Căn ${code}: thiếu loại căn.` });
  }
  return issues;
}

/** Discount must be a finite fraction in [0, 1). */
export function validateMethod(method: PaymentMethod): QuoteIssue[] {
  const r = method.discountRate;
  if (!Number.isFinite(r) || r < 0 || r >= 1) {
    return [
      {
        severity: "error",
        message: `Phương thức ${method.code}: chiết khấu ${formatPercent(r)}% không hợp lệ (0% ≤ chiết khấu < 100%).`,
      },
    ];
  }
  return [];
}

/**
 * Schedule rules: ≥1 installment, unique installment numbers, ratio in (0, 100%],
 * whole non-negative day offsets, ratios summing to exactly 100%.
 * Non-increasing day offsets are only a warning (data may be intentional).
 */
export function validateSchedule(
  methodCode: string,
  milestones: ScheduleMilestone[],
): QuoteIssue[] {
  if (milestones.length === 0) {
    return [
      {
        severity: "error",
        message: `Phương thức ${methodCode}: chưa có tiến độ thanh toán.`,
      },
    ];
  }
  const issues: QuoteIssue[] = [];
  const seen = new Set<number>();
  let sumPpm = 0;
  let prevDays = -Infinity;
  for (const m of milestones) {
    const label = `Phương thức ${methodCode} · đợt ${m.installment}`;
    if (!Number.isInteger(m.installment) || m.installment < 1) {
      issues.push({ severity: "error", message: `${label}: số đợt không hợp lệ.` });
    } else if (seen.has(m.installment)) {
      issues.push({ severity: "error", message: `${label}: trùng số đợt.` });
    }
    seen.add(m.installment);
    if (!Number.isFinite(m.ratio) || m.ratio <= 0 || m.ratio > 1) {
      issues.push({
        severity: "error",
        message: `${label}: tỷ lệ ${formatPercent(m.ratio)}% không hợp lệ.`,
      });
    } else {
      sumPpm += toPpm(m.ratio);
    }
    if (!Number.isInteger(m.daysFromQuote) || m.daysFromQuote < 0) {
      issues.push({
        severity: "error",
        message: `${label}: số ngày «${m.daysFromQuote}» phải là số nguyên ≥ 0.`,
      });
    } else if (m.daysFromQuote < prevDays) {
      issues.push({
        severity: "warning",
        message: `${label}: hạn thanh toán sớm hơn đợt trước.`,
      });
    }
    if (Number.isFinite(m.daysFromQuote)) prevDays = m.daysFromQuote;
  }
  if (sumPpm !== PPM && issues.every((i) => i.severity !== "error")) {
    issues.push({
      severity: "error",
      message: `Phương thức ${methodCode}: tổng tỷ lệ các đợt là ${formatPercent(sumPpm / PPM)}%, phải bằng 100%.`,
    });
  }
  return issues;
}

/**
 * Whole-dataset audit for the policy screen and Excel import:
 * duplicates, unknown references, plus per-method checks.
 * Unit availability (RESERVED/SOLD) is not a data error and is skipped here.
 */
export function validateDataset(ds: QuotationDataset): QuoteIssue[] {
  const issues: QuoteIssue[] = [];

  if (ds.units.length === 0) {
    issues.push({ severity: "error", message: "Bảng giá chưa có căn hộ nào." });
  }
  const unitCodes = new Set<string>();
  for (const u of ds.units) {
    if (!u.code) {
      issues.push({ severity: "error", message: "Có căn hộ thiếu mã căn." });
      continue;
    }
    if (unitCodes.has(u.code)) {
      issues.push({ severity: "error", message: `Mã căn ${u.code} bị trùng.` });
    }
    unitCodes.add(u.code);
    issues.push(...validateUnitData(u));
  }

  if (ds.methods.length === 0) {
    issues.push({
      severity: "error",
      message: "Chưa có phương thức thanh toán nào.",
    });
  }
  const methodCodes = new Set<string>();
  for (const m of ds.methods) {
    if (methodCodes.has(m.code)) {
      issues.push({
        severity: "error",
        message: `Mã phương thức ${m.code} bị trùng.`,
      });
    }
    methodCodes.add(m.code);
    issues.push(...validateMethod(m));
    issues.push(...validateSchedule(m.code, milestonesFor(ds.schedule, m.code)));
  }

  const orphan = new Set(
    ds.schedule.map((s) => s.methodCode).filter((c) => !methodCodes.has(c)),
  );
  for (const code of orphan) {
    issues.push({
      severity: "warning",
      message: `Tiến độ có mã phương thức ${code} không tồn tại trong PTTT — bị bỏ qua.`,
    });
  }
  return issues;
}
