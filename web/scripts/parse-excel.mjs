/**
 * Parse the exam Excel fixture into JSON files under web/data for seeding.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const xlsxPath = path.join(
  root,
  "SRS/05_Giam_sat_truyen_thong/Du_lieu_giam_sat_20_200.xlsx",
);
const outDir = path.join(__dirname, "../data");

fs.mkdirSync(outDir, { recursive: true });

const wb = XLSX.readFile(xlsxPath);

function sheetToJson(name) {
  const sheet = wb.Sheets[name];
  if (!sheet) throw new Error(`Missing sheet ${name}`);
  return XLSX.utils.sheet_to_json(sheet, { defval: null });
}

const sheets = {
  rules: sheetToJson("Quy_dinh"),
  brokers: sheetToJson("Moi_gioi"),
  accounts: sheetToJson("Tai_khoan"),
  company_posts: sheetToJson("Bai_cong_ty"),
  interactions: sheetToJson("Nhat_ky_tuong_tac"),
  posts: sheetToJson("Nhat_ky_dang_bai"),
  evidence_submissions: sheetToJson("Xac_thuc_Nop"),
  verification_posts: sheetToJson("Xac_thuc_Post"),
  verification_actions: sheetToJson("Xac_thuc_Tuong_tac"),
  verification_company_posts: sheetToJson("Xac_thuc_Bai_CTY"),
  url_lookup: sheetToJson("Xac_thuc_URL"),
};

for (const [key, rows] of Object.entries(sheets)) {
  const out = path.join(outDir, `${key}.json`);
  fs.writeFileSync(out, JSON.stringify(rows, null, 2));
  console.log(`${key}: ${rows.length} → ${out}`);
}
