import type { QuotationDataset } from "./types";

/**
 * Seed data transcribed from `SRS/01_Bao_gia/Du_lieu_bao_gia.xlsx`
 * (sheets Bang_gia, PTTT, Tien_do; dates/rules from Quy_tac).
 * SRS/ is gitignored, so the app ships this copy; users can re-import the
 * workbook or edit policies in the UI.
 */
export const DEFAULT_DATASET: QuotationDataset = {
  projectName: "Setia Edenia (mô phỏng)",
  defaultQuoteDate: "2026-12-09",
  units: [
    { code: "SIM-GA-0101", block: "GA", floor: 1, type: "1PN", area: 50.5, basePrice: 2350000000, status: "AVAILABLE" },
    { code: "SIM-GA-0202", block: "GA", floor: 2, type: "2PN", area: 65.2, basePrice: 3150000000, status: "AVAILABLE" },
    { code: "SIM-GA-0303", block: "GA", floor: 3, type: "2PN", area: 70, basePrice: 3400000000, status: "RESERVED" },
    { code: "SIM-GA-0404", block: "GA", floor: 4, type: "3PN", area: 89.3, basePrice: 4500000000, status: "AVAILABLE" },
    { code: "SIM-GB-0501", block: "GB", floor: 5, type: "1PN", area: 51, basePrice: 2490000000, status: "AVAILABLE" },
    { code: "SIM-GB-0602", block: "GB", floor: 6, type: "2PN", area: 68.5, basePrice: 3350000000, status: "AVAILABLE" },
    { code: "SIM-GB-0703", block: "GB", floor: 7, type: "2PN", area: 72.1, basePrice: 3680000000, status: "SOLD" },
    { code: "SIM-GC-0801", block: "GC", floor: 8, type: "3PN", area: 90.5, basePrice: 4700000000, status: "AVAILABLE" },
    { code: "SIM-GC-0902", block: "GC", floor: 9, type: "2PN", area: 67, basePrice: 3480000000, status: "AVAILABLE" },
    { code: "SIM-GC-1003", block: "GC", floor: 10, type: "3PN", area: 95, basePrice: 5100000000, status: "AVAILABLE" },
  ],
  methods: [
    { code: "PT01", name: "Tiêu chuẩn", discountRate: 0 },
    { code: "PT02", name: "Thanh toán nhanh", discountRate: 0.02 },
    { code: "PT03", name: "Thanh toán sớm", discountRate: 0.04 },
  ],
  schedule: [
    { methodCode: "PT01", installment: 1, daysFromQuote: 0, ratio: 0.1 },
    { methodCode: "PT01", installment: 2, daysFromQuote: 30, ratio: 0.2 },
    { methodCode: "PT01", installment: 3, daysFromQuote: 90, ratio: 0.3 },
    { methodCode: "PT01", installment: 4, daysFromQuote: 180, ratio: 0.4 },
    { methodCode: "PT02", installment: 1, daysFromQuote: 0, ratio: 0.3 },
    { methodCode: "PT02", installment: 2, daysFromQuote: 30, ratio: 0.4 },
    { methodCode: "PT02", installment: 3, daysFromQuote: 90, ratio: 0.3 },
    { methodCode: "PT03", installment: 1, daysFromQuote: 0, ratio: 0.5 },
    { methodCode: "PT03", installment: 2, daysFromQuote: 15, ratio: 0.45 },
    { methodCode: "PT03", installment: 3, daysFromQuote: 90, ratio: 0.05 },
  ],
};
