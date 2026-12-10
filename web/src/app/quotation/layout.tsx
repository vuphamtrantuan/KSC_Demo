import type { Metadata } from "next";
import { Noto_Sans } from "next/font/google";
import "./quotation.css";

/** Same typeface as Mau_bao_gia_trong.pdf so the printed sheet matches. */
const sheetFont = Noto_Sans({
  variable: "--font-quote",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Báo giá căn hộ · AVI Realty",
  description: "Đề 01 — tra cứu căn hộ, tính giá ưu đãi, tiến độ thanh toán, xuất phiếu báo giá",
};

export default function QuotationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className={sheetFont.variable}>{children}</div>;
}
