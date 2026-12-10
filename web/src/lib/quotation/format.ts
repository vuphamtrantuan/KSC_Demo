const VND = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** 2350000000 → "2.350.000.000" (vi-VN thousand separators, no currency suffix). */
export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  return VND.format(amount);
}

/** Fraction → percent number text: 0.025 → "2,5" (caller appends "%"). */
export function formatPercent(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "—";
  return DECIMAL.format(Math.round(rate * 1e6) / 1e4);
}

/** Plain decimal in vi-VN: 50.5 → "50,5". */
export function formatDecimal(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return DECIMAL.format(value);
}

/** ISO "2026-12-09" → "09/12/2026". Returns the input unchanged when not ISO. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/**
 * Parse user-typed numbers in either vi-VN or en style.
 * "2,5" → 2.5 · "2.350.000.000" → 2350000000 · "1,234.5" → 1234.5.
 * Returns null for empty or non-numeric input.
 */
export function parseLooseNumber(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  let s = raw.trim().replace(/\s|đ|₫|%/gi, "");
  if (!s) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // The later separator is the decimal mark.
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma >= 0) {
    // "2,5" decimal, "2,350,000" thousands.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.split(",").join("") : s.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.split(".").join("");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
