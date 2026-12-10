/** Sale status of a unit, as written in sheet `Bang_gia` column «Trạng thái». */
export type UnitStatus = "AVAILABLE" | "RESERVED" | "SOLD";

export const UNIT_STATUSES: UnitStatus[] = ["AVAILABLE", "RESERVED", "SOLD"];

/** One row of sheet `Bang_gia`. Numeric fields are null when missing/invalid in source data. */
export type ApartmentUnit = {
  code: string;
  block: string;
  floor: number | null;
  type: string;
  area: number | null;
  basePrice: number | null;
  /** Raw status text; anything outside UNIT_STATUSES is flagged by validation. */
  status: string;
};

/** One row of sheet `PTTT`. `discountRate` is a fraction (0.02 = 2%). */
export type PaymentMethod = {
  code: string;
  name: string;
  discountRate: number;
};

/** One row of sheet `Tien_do`. `ratio` is a fraction (0.1 = 10%). */
export type ScheduleMilestone = {
  methodCode: string;
  installment: number;
  daysFromQuote: number;
  ratio: number;
};

/** Everything a quotation is computed from. */
export type QuotationDataset = {
  projectName: string;
  defaultQuoteDate: string;
  units: ApartmentUnit[];
  methods: PaymentMethod[];
  schedule: ScheduleMilestone[];
};

export type IssueSeverity = "error" | "warning";

/** Validation finding. `error` blocks a valid quotation, `warning` is informational. */
export type QuoteIssue = {
  severity: IssueSeverity;
  message: string;
};

/** One computed payment installment. */
export type Installment = {
  installment: number;
  daysFromQuote: number;
  dueDate: string;
  ratio: number;
  amount: number;
};

/** Full computed quotation for one unit × one payment method × one quote date. */
export type QuoteResult = {
  unit: ApartmentUnit;
  method: PaymentMethod;
  quoteDate: string;
  basePrice: number;
  discountAmount: number;
  finalPrice: number;
  installments: Installment[];
  total: number;
  /** Σ installments === finalPrice. */
  reconciled: boolean;
  issues: QuoteIssue[];
  /** No `error` issue: the quotation may be exported. */
  valid: boolean;
};
