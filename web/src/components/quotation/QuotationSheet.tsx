import {
  formatDate,
  formatDecimal,
  formatPercent,
  formatVnd,
} from "@/lib/quotation/format";
import type { QuoteResult } from "@/lib/quotation/types";

/** "Thanh toán nhanh (PT02)" — method label used on the sheet and in tables. */
export function methodLabel(method: { code: string; name: string }): string {
  return method.name ? `${method.name} (${method.code})` : method.code;
}

/**
 * A4 quotation sheet laid out like `Mau_bao_gia_trong.pdf`: logo, title,
 * «Thông tin căn hộ», «Giá bán và ưu đãi», «Tiến độ thanh toán» table,
 * total and note. Invalid quotes get a «KHÔNG HỢP LỆ» watermark.
 */
export function QuotationSheet({
  quote,
  projectName,
}: {
  quote: QuoteResult;
  projectName: string;
}) {
  const { unit, method } = quote;
  return (
    <article className={`qt-sheet ${quote.valid ? "" : "is-invalid"}`}>
      {!quote.valid ? (
        <div className="qt-sheet-watermark" aria-hidden>
          KHÔNG HỢP LỆ
        </div>
      ) : null}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="qt-sheet-logo"
        src="/quotation/kansas-capital-logo.png"
        alt="Kansas Capital"
      />

      <h1 className="qt-sheet-title">PHIẾU BÁO GIÁ CĂN HỘ</h1>
      <p className="qt-sheet-sub">MẪU THỰC HÀNH – KHÔNG CÓ GIÁ TRỊ GIAO DỊCH</p>

      <h2 className="qt-sheet-h">Thông tin căn hộ</h2>
      <div className="qt-sheet-lines">
        <p>Dự án: {projectName}</p>
        <p>
          Mã căn: <b>{unit.code}</b>
          <span className="qt-gap" />
          Block: <b>{unit.block || "—"}</b>
          <span className="qt-gap" />
          Tầng: <b>{unit.floor ?? "—"}</b>
        </p>
        <p>
          Loại căn: <b>{unit.type || "—"}</b>
          <span className="qt-gap" />
          Diện tích: <b>{formatDecimal(unit.area)}</b> m²
        </p>
        <p>
          Ngày báo giá: <b>{quote.quoteDate ? formatDate(quote.quoteDate) : "—"}</b>
          <span className="qt-gap" />
          Phương thức: <b>{methodLabel(method)}</b>
        </p>
      </div>

      <h2 className="qt-sheet-h">Giá bán và ưu đãi</h2>
      <div className="qt-sheet-lines">
        <p>
          Giá gốc: <b>{formatVnd(quote.basePrice || null)}</b> đồng
        </p>
        <p>
          Chiết khấu: <b>{formatPercent(method.discountRate)}</b> %
        </p>
        <p>
          Giá sau ưu đãi: <b>{formatVnd(quote.basePrice ? quote.finalPrice : null)}</b>{" "}
          đồng
        </p>
      </div>

      <h2 className="qt-sheet-h">Tiến độ thanh toán</h2>
      <table className="qt-sheet-table">
        <thead>
          <tr>
            <th>Đợt</th>
            <th>Ngày đến hạn</th>
            <th>Tỷ lệ</th>
            <th>Số tiền (đồng)</th>
          </tr>
        </thead>
        <tbody>
          {quote.installments.map((i) => (
            <tr key={i.installment}>
              <td>{i.installment}</td>
              <td>{i.dueDate ? formatDate(i.dueDate) : "—"}</td>
              <td>{formatPercent(i.ratio)}%</td>
              <td>{formatVnd(quote.basePrice ? i.amount : null)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="qt-sheet-total">
        Tổng thanh toán: <b>{formatVnd(quote.basePrice ? quote.total : null)}</b> đồng
      </p>
      <p className="qt-sheet-note">
        Ghi chú: Mẫu chỉ dùng để kiểm tra định dạng, không phải phiếu báo giá
        chính thức của dự án.
      </p>
      {!quote.valid ? (
        <ul className="qt-sheet-errors">
          {quote.issues
            .filter((i) => i.severity === "error")
            .map((i) => (
              <li key={i.message}>{i.message}</li>
            ))}
        </ul>
      ) : null}
    </article>
  );
}
