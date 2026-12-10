"use client";

import { useRef, useState } from "react";
import { resetDataset, saveDataset } from "@/lib/quotation/datasetStore";
import { datasetFromSheets, type SheetRows } from "@/lib/quotation/excel";
import {
  formatDecimal,
  formatPercent,
  formatVnd,
  parseLooseNumber,
} from "@/lib/quotation/format";
import {
  UNIT_STATUSES,
  type ApartmentUnit,
  type PaymentMethod,
  type QuotationDataset,
  type QuoteIssue,
  type ScheduleMilestone,
} from "@/lib/quotation/types";
import {
  PPM,
  isKnownStatus,
  statusLabel,
  toPpm,
  validateDataset,
} from "@/lib/quotation/validation";
import { IssueList } from "./IssueList";

/**
 * Text input that commits a parsed number on blur / Enter, so typing "2,"
 * is not clobbered mid-edit. Remounts when the stored value changes
 * (reset, import) to show the new value.
 */
function NumberField({
  value,
  display,
  onCommit,
  label,
  suffix,
}: {
  value: number | null;
  display: (v: number | null) => string;
  onCommit: (v: number | null) => void;
  label: string;
  suffix?: string;
}) {
  const invalid = value == null || !Number.isFinite(value);
  const commit = (text: string) => {
    const next = parseLooseNumber(text);
    if (next !== value) onCommit(next);
  };
  return (
    <span className="qt-num-field">
      <input
        key={String(value)}
        type="text"
        inputMode="decimal"
        aria-label={label}
        aria-invalid={invalid}
        defaultValue={invalid ? "" : display(value)}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
        }}
      />
      {suffix ? <span className="qt-num-suffix">{suffix}</span> : null}
    </span>
  );
}

const pct = (v: number | null) => (v == null ? "" : formatPercent(v));
const plain = (v: number | null) => (v == null ? "" : String(v));

/** Fraction → percent points; invalid stays null (JSON turns NaN into null). */
const toPoints = (rate: number | null) =>
  rate != null && Number.isFinite(rate) ? rate * 100 : null;

/** Re-number one method's installments 1..n in their current order. */
function renumber(schedule: ScheduleMilestone[], methodCode: string): ScheduleMilestone[] {
  let n = 0;
  return schedule.map((m) =>
    m.methodCode === methodCode ? { ...m, installment: ++n } : m,
  );
}

/**
 * «Bảng giá & chính sách» tab. Every edit is saved immediately and every
 * quotation recalculates from it (exam live test: change a discount or a
 * payment milestone → new quotation without editing lines by hand).
 */
export function PolicyEditor({
  dataset,
  customized,
}: {
  dataset: QuotationDataset;
  customized: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    summary: string;
    issues: QuoteIssue[];
  } | null>(null);
  const issues = validateDataset(dataset);

  const save = (patch: Partial<QuotationDataset>) =>
    saveDataset({ ...dataset, ...patch });

  const updateMethod = (code: string, patch: Partial<PaymentMethod>) =>
    save({
      methods: dataset.methods.map((m) => (m.code === code ? { ...m, ...patch } : m)),
    });

  const updateMilestone = (index: number, patch: Partial<ScheduleMilestone>) =>
    save({
      schedule: dataset.schedule.map((m, i) => (i === index ? { ...m, ...patch } : m)),
    });

  const addMilestone = (methodCode: string) => {
    const own = dataset.schedule.filter((m) => m.methodCode === methodCode);
    const lastDays = own.length ? own[own.length - 1].daysFromQuote : 0;
    save({
      schedule: renumber(
        [
          ...dataset.schedule,
          {
            methodCode,
            installment: own.length + 1,
            daysFromQuote: Number.isFinite(lastDays) ? lastDays + 30 : 0,
            ratio: 0,
          },
        ],
        methodCode,
      ),
    });
  };

  const removeMilestone = (index: number) => {
    const methodCode = dataset.schedule[index].methodCode;
    save({
      schedule: renumber(
        dataset.schedule.filter((_, i) => i !== index),
        methodCode,
      ),
    });
  };

  const updateUnit = (index: number, patch: Partial<ApartmentUnit>) =>
    save({
      units: dataset.units.map((u, i) => (i === index ? { ...u, ...patch } : u)),
    });

  /** Read an .xlsx with the same sheets as Du_lieu_bao_gia.xlsx and replace the dataset. */
  async function importWorkbook(file: File) {
    setImporting(true);
    setImportResult(null);
    const XLSX = await import("xlsx");
    let sheets: SheetRows;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      sheets = Object.fromEntries(
        wb.SheetNames.map((name) => [
          name,
          XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], {
            defval: null,
          }),
        ]),
      );
    } catch {
      setImportResult({
        summary: `Không đọc được file «${file.name}». Hãy chọn file .xlsx hợp lệ.`,
        issues: [],
      });
      setImporting(false);
      return;
    }
    const result = datasetFromSheets(sheets);
    if (result.dataset) {
      saveDataset(result.dataset);
      setImportResult({
        summary: `Đã nhập «${file.name}»: ${result.dataset.units.length} căn, ${result.dataset.methods.length} phương thức, ${result.dataset.schedule.length} mốc thanh toán.`,
        issues: result.issues,
      });
    } else {
      setImportResult({
        summary: `Không nhập được «${file.name}».`,
        issues: result.issues,
      });
    }
    setImporting(false);
  }

  function confirmReset() {
    if (window.confirm("Khôi phục dữ liệu gốc từ file Excel đề bài? Mọi chỉnh sửa sẽ mất.")) {
      resetDataset();
      setImportResult(null);
    }
  }

  return (
    <div className="qt-policy">
      <section className="card qt-policy-head">
        <div>
          <h2>Nguồn dữ liệu</h2>
          <p className="sub">
            {customized
              ? "Đang dùng dữ liệu đã chỉnh sửa / nhập trên trình duyệt này."
              : "Đang dùng dữ liệu gốc Du_lieu_bao_gia.xlsx."}{" "}
            Sửa ô rồi bấm Enter hoặc rời ô — báo giá tính lại ngay.
          </p>
        </div>
        <div className="qt-actions">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) void importWorkbook(file);
            }}
          />
          <button
            type="button"
            className="btn o"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
          >
            {importing ? "Đang đọc…" : "Nhập file Excel"}
          </button>
          <button
            type="button"
            className="btn o"
            disabled={!customized}
            onClick={confirmReset}
          >
            Khôi phục dữ liệu gốc
          </button>
        </div>
        {importResult ? (
          <div className="qt-import-result" role="status">
            <p>{importResult.summary}</p>
            {importResult.issues.length > 0 ? (
              <IssueList issues={importResult.issues} />
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="card">
        <h2>Kiểm tra dữ liệu</h2>
        {issues.length === 0 ? (
          <p className="qt-ok">Dữ liệu hợp lệ: tổng tỷ lệ mỗi phương thức = 100%, giá và trạng thái đầy đủ.</p>
        ) : (
          <IssueList issues={issues} />
        )}
      </section>

      <section className="card">
        <h2>Phương thức thanh toán (PTTT)</h2>
        <div className="qt-table-wrap">
          <table className="qt-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên phương thức</th>
                <th className="num">Chiết khấu</th>
              </tr>
            </thead>
            <tbody>
              {dataset.methods.map((m) => (
                <tr key={m.code}>
                  <td>{m.code}</td>
                  <td>
                    <input
                      key={m.name}
                      className="qt-text-field"
                      type="text"
                      aria-label={`Tên ${m.code}`}
                      defaultValue={m.name}
                      onBlur={(e) => {
                        const name = e.currentTarget.value.trim();
                        if (name && name !== m.name) updateMethod(m.code, { name });
                      }}
                    />
                  </td>
                  <td className="num">
                    <NumberField
                      label={`Chiết khấu ${m.code}`}
                      value={toPoints(m.discountRate)}
                      display={(v) => pct(v == null ? null : v / 100)}
                      suffix="%"
                      onCommit={(v) =>
                        updateMethod(m.code, { discountRate: v == null ? Number.NaN : v / 100 })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Tiến độ thanh toán</h2>
        <div className="qt-schedule-grid">
          {dataset.methods.map((method) => {
            const rows = dataset.schedule
              .map((m, index) => ({ m, index }))
              .filter(({ m }) => m.methodCode === method.code);
            const sumPpm = rows.reduce((a, { m }) => a + toPpm(m.ratio), 0);
            return (
              <div key={method.code} className="qt-schedule">
                <h3>
                  {method.code} · {method.name}
                </h3>
                <table className="qt-table">
                  <thead>
                    <tr>
                      <th>Đợt</th>
                      <th className="num">Số ngày từ ngày báo giá</th>
                      <th className="num">Tỷ lệ</th>
                      <th aria-label="Xóa" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ m, index }) => (
                      <tr key={index}>
                        <td>{m.installment}</td>
                        <td className="num">
                          <NumberField
                            label={`Số ngày ${method.code} đợt ${m.installment}`}
                            value={m.daysFromQuote}
                            display={plain}
                            suffix="ngày"
                            onCommit={(v) =>
                              updateMilestone(index, { daysFromQuote: v ?? Number.NaN })
                            }
                          />
                        </td>
                        <td className="num">
                          <NumberField
                            label={`Tỷ lệ ${method.code} đợt ${m.installment}`}
                            value={toPoints(m.ratio)}
                            display={(v) => pct(v == null ? null : v / 100)}
                            suffix="%"
                            onCommit={(v) =>
                              updateMilestone(index, { ratio: v == null ? Number.NaN : v / 100 })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-ghost-danger"
                            title={`Xóa đợt ${m.installment}`}
                            aria-label={`Xóa đợt ${m.installment}`}
                            onClick={() => removeMilestone(index)}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="qt-schedule-foot">
                  <span className={sumPpm === PPM ? "qt-ok" : "qt-bad"}>
                    Tổng tỷ lệ: {formatPercent(sumPpm / PPM)}%
                  </span>
                  <button
                    type="button"
                    className="qt-link"
                    onClick={() => addMilestone(method.code)}
                  >
                    + Thêm đợt
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2>Bảng giá căn hộ</h2>
        <div className="qt-table-wrap">
          <table className="qt-table">
            <thead>
              <tr>
                <th>Mã căn</th>
                <th>Block</th>
                <th className="num">Tầng</th>
                <th>Loại căn</th>
                <th className="num">Diện tích</th>
                <th className="num">Giá gốc</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {dataset.units.map((u, index) => (
                <tr key={`${u.code}-${index}`}>
                  <td>{u.code || "—"}</td>
                  <td>{u.block || "—"}</td>
                  <td className="num">{u.floor ?? "—"}</td>
                  <td>{u.type || "—"}</td>
                  <td className="num">
                    <NumberField
                      label={`Diện tích ${u.code}`}
                      value={u.area}
                      display={(v) => formatDecimal(v)}
                      suffix="m²"
                      onCommit={(v) => updateUnit(index, { area: v })}
                    />
                  </td>
                  <td className="num">
                    <NumberField
                      label={`Giá gốc ${u.code}`}
                      value={u.basePrice}
                      display={(v) => formatVnd(v)}
                      suffix="đ"
                      onCommit={(v) => updateUnit(index, { basePrice: v })}
                    />
                  </td>
                  <td>
                    <select
                      className="qt-select"
                      aria-label={`Trạng thái ${u.code}`}
                      value={u.status}
                      onChange={(e) => updateUnit(index, { status: e.target.value })}
                    >
                      {!isKnownStatus(u.status) ? (
                        <option value={u.status}>{u.status || "(trống)"} · không hợp lệ</option>
                      ) : null}
                      {UNIT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s} · {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
