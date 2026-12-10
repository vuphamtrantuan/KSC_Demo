import {
  formatDate,
  formatPercent,
  formatVnd,
} from "@/lib/quotation/format";
import type { QuoteResult } from "@/lib/quotation/types";
import { methodLabel } from "./QuotationSheet";

/**
 * Side-by-side comparison of every payment method for one unit (rule «So sánh»):
 * discount, price after discount, saving vs the first (standard) method,
 * each installment's due date / ratio / amount, total and reconciliation.
 * Columns are clickable when `onSelect` is given (screen); static in print.
 */
export function MethodComparison({
  quotes,
  selected,
  onSelect,
}: {
  quotes: QuoteResult[];
  selected?: string;
  onSelect?: (methodCode: string) => void;
}) {
  if (quotes.length === 0) {
    return <p className="sub">Chưa có phương thức thanh toán để so sánh.</p>;
  }
  const hasPrice = quotes[0].basePrice > 0;
  const baseline = quotes[0];
  const rows = Math.max(...quotes.map((q) => q.installments.length));
  const best = hasPrice
    ? Math.min(...quotes.filter((q) => q.reconciled).map((q) => q.finalPrice))
    : null;

  const head = (q: QuoteResult) =>
    onSelect ? (
      <button
        type="button"
        className="qt-compare-pick"
        aria-pressed={selected === q.method.code}
        onClick={() => onSelect(q.method.code)}
      >
        {methodLabel(q.method)}
      </button>
    ) : (
      methodLabel(q.method)
    );

  return (
    <div className="qt-table-wrap">
      <table className="qt-table qt-compare">
        <thead>
          <tr>
            <th>Tiêu chí</th>
            {quotes.map((q) => (
              <th
                key={q.method.code}
                className={selected === q.method.code ? "is-selected" : ""}
              >
                {head(q)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Chiết khấu</td>
            {quotes.map((q) => (
              <td key={q.method.code} className="num">
                {formatPercent(q.method.discountRate)}%
              </td>
            ))}
          </tr>
          <tr>
            <td>Tiền chiết khấu</td>
            {quotes.map((q) => (
              <td key={q.method.code} className="num">
                {hasPrice ? formatVnd(q.discountAmount) : "—"}
              </td>
            ))}
          </tr>
          <tr className="qt-row-strong">
            <td>Giá sau ưu đãi</td>
            {quotes.map((q) => (
              <td
                key={q.method.code}
                className={`num ${best != null && q.finalPrice === best ? "is-best" : ""}`}
              >
                {hasPrice ? formatVnd(q.finalPrice) : "—"}
              </td>
            ))}
          </tr>
          <tr>
            <td>Chênh lệch so với {baseline.method.code}</td>
            {quotes.map((q) => (
              <td key={q.method.code} className="num">
                {hasPrice ? formatVnd(q.finalPrice - baseline.finalPrice) : "—"}
              </td>
            ))}
          </tr>
          <tr>
            <td>Số đợt / hạn cuối</td>
            {quotes.map((q) => {
              const last = q.installments[q.installments.length - 1];
              return (
                <td key={q.method.code} className="num">
                  {q.installments.length} đợt
                  {last ? ` · +${last.daysFromQuote} ngày` : ""}
                </td>
              );
            })}
          </tr>
          {Array.from({ length: rows }, (_, idx) => (
            <tr key={`inst-${idx}`}>
              <td>Đợt {idx + 1}</td>
              {quotes.map((q) => {
                const i = q.installments[idx];
                return (
                  <td key={q.method.code} className="num">
                    {i ? (
                      <>
                        <span className="qt-inst-amt">
                          {hasPrice ? formatVnd(i.amount) : "—"}
                        </span>
                        <small>
                          {formatPercent(i.ratio)}% ·{" "}
                          {i.dueDate ? formatDate(i.dueDate) : "—"}
                        </small>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="qt-row-strong">
            <td>Tổng thanh toán</td>
            {quotes.map((q) => (
              <td key={q.method.code} className="num">
                {hasPrice ? formatVnd(q.total) : "—"}
              </td>
            ))}
          </tr>
          <tr>
            <td>Đối soát tổng</td>
            {quotes.map((q) => (
              <td
                key={q.method.code}
                className={`num ${q.reconciled ? "is-ok" : "is-bad"}`}
              >
                {q.reconciled ? "Khớp ✓" : "Lệch ✕"}
              </td>
            ))}
          </tr>
          <tr>
            <td>Xuất báo giá</td>
            {quotes.map((q) => (
              <td
                key={q.method.code}
                className={`num ${q.valid ? "is-ok" : "is-bad"}`}
              >
                {q.valid ? "Hợp lệ" : "Không hợp lệ"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
