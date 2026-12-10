"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useQuotationDataset } from "@/lib/quotation/datasetStore";
import {
  formatDate,
  formatDecimal,
  formatPercent,
  formatVnd,
} from "@/lib/quotation/format";
import { compareMethods } from "@/lib/quotation/pricing";
import type { QuoteResult } from "@/lib/quotation/types";
import { statusLabel } from "@/lib/quotation/validation";
import { IssueList } from "./IssueList";
import { MethodComparison } from "./MethodComparison";
import { PolicyEditor } from "./PolicyEditor";
import { QuotationSheet, methodLabel } from "./QuotationSheet";
import { UnitLookup } from "./UnitLookup";

type Tab = "quote" | "policy";
type PrintMode = "single" | "all" | "compare";

/** Browser «Save as PDF» uses document.title as the default file name. */
function printFileName(mode: PrintMode, quote: QuoteResult): string {
  const date = quote.quoteDate.replaceAll("-", "");
  if (mode === "single") {
    return `Bao_gia_${quote.unit.code}_${quote.method.code}_${date}`;
  }
  if (mode === "all") return `Bao_gia_${quote.unit.code}_3_phuong_thuc_${date}`;
  return `So_sanh_PTTT_${quote.unit.code}_${date}`;
}

/**
 * Báo giá căn hộ module. Flow: look up a unit → pick quote date + payment
 * method → compare all methods → preview the sheet → print / save as PDF.
 * Selection is kept in the URL so a quotation link can be shared or reloaded.
 */
export function QuotationApp() {
  const router = useRouter();
  const sp = useSearchParams();
  const { dataset, customized } = useQuotationDataset();
  const [printMode, setPrintMode] = useState<PrintMode | null>(null);

  const tab: Tab = sp.get("tab") === "policy" ? "policy" : "quote";
  const unitCode = sp.get("unit") ?? "";
  const quoteDate = sp.get("date") ?? dataset.defaultQuoteDate;
  const method =
    dataset.methods.find((m) => m.code === sp.get("method")) ?? dataset.methods[0];
  const unit = dataset.units.find((u) => u.code === unitCode);

  const quotes = useMemo(
    () => (unit ? compareMethods(dataset, unit.code, quoteDate) : []),
    [dataset, unit, quoteDate],
  );
  const quote = quotes.find((q) => q.method.code === method?.code) ?? null;
  const allValid = quotes.length > 0 && quotes.every((q) => q.valid);

  /** Patch URL params in place (empty value removes the param). */
  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `/quotation?${qs}` : "/quotation", { scroll: false });
  }

  /** Render the print-only area synchronously, then open the print dialog. */
  function print(mode: PrintMode) {
    if (!quote) return;
    flushSync(() => setPrintMode(mode));
    const previous = document.title;
    document.title = printFileName(mode, quote);
    window.print();
    document.title = previous;
  }

  return (
    <div className="qt-app">
      <div className="qt-screen">
        <header className="topbar qt-topbar">
          <div className="topbar-brand">
            <Link className="brand" href="/" title="Về trang chọn hệ thống">
              AVI REALTY
              <span>Báo giá căn hộ</span>
            </Link>
          </div>
          <nav className="qt-tabs" aria-label="Báo giá căn hộ">
            <button
              type="button"
              className={tab === "quote" ? "is-active" : ""}
              aria-current={tab === "quote" ? "page" : undefined}
              onClick={() => update({ tab: "" })}
            >
              Lập báo giá
            </button>
            <button
              type="button"
              className={tab === "policy" ? "is-active" : ""}
              aria-current={tab === "policy" ? "page" : undefined}
              onClick={() => update({ tab: "policy" })}
            >
              Bảng giá &amp; chính sách
            </button>
          </nav>
          <Link className="qt-link" href="/">
            ← Trang chủ
          </Link>
        </header>

        <main className="wrap qt-wrap">
          <div className="crumb">
            Báo giá căn hộ › {tab === "quote" ? "Lập báo giá" : "Bảng giá & chính sách"}
          </div>
          <div className="tr">
            <h1>{tab === "quote" ? "Lập báo giá căn hộ" : "Bảng giá & chính sách"}</h1>
          </div>
          <p className="sub">
            Dự án {dataset.projectName}. Toàn bộ giá và chính sách là giả lập — không dùng để tư
            vấn khách hàng thật.
          </p>
          {customized ? (
            <p className="qt-banner">
              Đang dùng dữ liệu đã chỉnh sửa trên trình duyệt này.{" "}
              {tab === "quote" ? (
                <button type="button" className="qt-link" onClick={() => update({ tab: "policy" })}>
                  Xem / khôi phục
                </button>
              ) : null}
            </p>
          ) : null}

          {tab === "policy" ? (
            <PolicyEditor dataset={dataset} customized={customized} />
          ) : (
            <div className="qt-flow">
              <section className="card">
                <h2>1. Tra cứu căn hộ</h2>
                <UnitLookup
                  units={dataset.units}
                  selected={unitCode}
                  onSelect={(code) => update({ unit: code })}
                />
              </section>

              <section className="card qt-form">
                <h2>2. Thông tin báo giá</h2>
                {unit ? (
                  <dl className="qt-unit-summary">
                    <div>
                      <dt>Mã căn</dt>
                      <dd>{unit.code}</dd>
                    </div>
                    <div>
                      <dt>Block · Tầng</dt>
                      <dd>
                        {unit.block || "—"} · {unit.floor ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Loại căn</dt>
                      <dd>{unit.type || "—"}</dd>
                    </div>
                    <div>
                      <dt>Diện tích</dt>
                      <dd>{formatDecimal(unit.area)} m²</dd>
                    </div>
                    <div>
                      <dt>Giá gốc</dt>
                      <dd>{formatVnd(unit.basePrice)} đồng</dd>
                    </div>
                    <div>
                      <dt>Trạng thái</dt>
                      <dd>
                        <span className={`qt-status qt-status-${unit.status.toLowerCase() || "unknown"}`}>
                          {unit.status || "?"} · {statusLabel(unit.status)}
                        </span>
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="qt-empty">
                    {unitCode
                      ? `Không tìm thấy căn «${unitCode}» trong bảng giá hiện tại. Chọn lại ở bảng trên.`
                      : "Chưa chọn căn — bấm một dòng ở bảng trên."}
                  </p>
                )}

                <div className="qt-form-row">
                  <label className="f">
                    Ngày báo giá
                    <input
                      type="date"
                      value={quoteDate}
                      onChange={(e) => update({ date: e.target.value })}
                    />
                  </label>
                  {quoteDate !== dataset.defaultQuoteDate ? (
                    <button type="button" className="qt-link" onClick={() => update({ date: "" })}>
                      Về mặc định {formatDate(dataset.defaultQuoteDate)}
                    </button>
                  ) : null}
                </div>

                <fieldset className="qt-methods">
                  <legend>Phương thức thanh toán</legend>
                  {dataset.methods.length === 0 ? (
                    <p className="qt-empty">Chưa có phương thức — thêm ở tab «Bảng giá &amp; chính sách».</p>
                  ) : null}
                  {dataset.methods.map((m) => {
                    const q = quotes.find((x) => x.method.code === m.code);
                    return (
                      <label
                        key={m.code}
                        className={`qt-method ${m.code === method?.code ? "is-active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="method"
                          value={m.code}
                          checked={m.code === method?.code}
                          onChange={() => update({ method: m.code })}
                        />
                        <span className="qt-method-name">{methodLabel(m)}</span>
                        <span className="qt-method-meta">
                          Chiết khấu {formatPercent(m.discountRate)}%
                          {q && q.basePrice > 0 ? ` · ${formatVnd(q.finalPrice)} đ` : ""}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              </section>

              {quote ? (
                <>
                  {quote.issues.length > 0 ? (
                    <section
                      className={`card qt-alert ${quote.valid ? "is-warning" : "is-error"}`}
                      role={quote.valid ? "status" : "alert"}
                    >
                      <h2>
                        {quote.valid
                          ? "Lưu ý dữ liệu"
                          : "Không xuất được báo giá hợp lệ"}
                      </h2>
                      <IssueList issues={quote.issues} />
                    </section>
                  ) : null}

                  <section className="card">
                    <div className="qt-section-head">
                      <h2>3. So sánh {quotes.length} phương thức thanh toán</h2>
                      <button
                        type="button"
                        className="btn o"
                        disabled={!allValid}
                        title={allValid ? undefined : "Chỉ in khi mọi phương thức hợp lệ"}
                        onClick={() => print("compare")}
                      >
                        In bảng so sánh
                      </button>
                    </div>
                    <MethodComparison
                      quotes={quotes}
                      selected={method?.code}
                      onSelect={(code) => update({ method: code })}
                    />
                  </section>

                  <section className="card">
                    <div className="qt-section-head">
                      <h2>4. Phiếu báo giá · {methodLabel(quote.method)}</h2>
                      <div className="qt-actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={!quote.valid}
                          onClick={() => print("single")}
                        >
                          In / Lưu PDF
                        </button>
                        <button
                          type="button"
                          className="btn o"
                          disabled={!allValid}
                          title={allValid ? undefined : "Chỉ in khi mọi phương thức hợp lệ"}
                          onClick={() => print("all")}
                        >
                          In cả {quotes.length} phương thức
                        </button>
                      </div>
                    </div>
                    {!quote.valid ? (
                      <p className="qt-bad">
                        Phiếu dưới đây chỉ để xem — không xuất PDF vì báo giá không hợp lệ.
                      </p>
                    ) : null}
                    <div className="qt-preview">
                      <QuotationSheet quote={quote} projectName={dataset.projectName} />
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}
        </main>
      </div>

      <div className="qt-print-root" aria-hidden>
        {quote && printMode === "single" ? (
          <QuotationSheet quote={quote} projectName={dataset.projectName} />
        ) : null}
        {quote && printMode === "all"
          ? quotes.map((q) => (
              <QuotationSheet key={q.method.code} quote={q} projectName={dataset.projectName} />
            ))
          : null}
        {quote && printMode === "compare" ? (
          <article className="qt-sheet qt-sheet-compare">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="qt-sheet-logo"
              src="/quotation/kansas-capital-logo.png"
              alt="Kansas Capital"
            />
            <h1 className="qt-sheet-title">SO SÁNH PHƯƠNG THỨC THANH TOÁN</h1>
            <p className="qt-sheet-sub">MẪU THỰC HÀNH – KHÔNG CÓ GIÁ TRỊ GIAO DỊCH</p>
            <div className="qt-sheet-lines">
              <p>Dự án: {dataset.projectName}</p>
              <p>
                Mã căn: <b>{quote.unit.code}</b>
                <span className="qt-gap" />
                Loại căn: <b>{quote.unit.type}</b>
                <span className="qt-gap" />
                Diện tích: <b>{formatDecimal(quote.unit.area)}</b> m²
                <span className="qt-gap" />
                Ngày báo giá: <b>{formatDate(quote.quoteDate)}</b>
              </p>
            </div>
            <MethodComparison quotes={quotes} />
          </article>
        ) : null}
      </div>
    </div>
  );
}
