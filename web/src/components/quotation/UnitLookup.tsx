"use client";

import { useMemo, useState } from "react";
import { formatDecimal, formatVnd } from "@/lib/quotation/format";
import type { ApartmentUnit } from "@/lib/quotation/types";
import { statusLabel } from "@/lib/quotation/validation";

const ALL = "";

/** Distinct non-empty values of one field, sorted, for filter dropdowns. */
function distinct(units: ApartmentUnit[], pick: (u: ApartmentUnit) => string) {
  return [...new Set(units.map(pick).filter(Boolean))].sort();
}

/**
 * Price-list lookup: search by code + filter by block / type / status.
 * Shows area, type, base price and status (minimum function «Tra cứu căn hộ»).
 * Non-AVAILABLE units stay selectable so the user sees why they cannot be quoted.
 */
export function UnitLookup({
  units,
  selected,
  onSelect,
}: {
  units: ApartmentUnit[];
  selected: string;
  onSelect: (code: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [block, setBlock] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [status, setStatus] = useState(ALL);

  const blocks = useMemo(() => distinct(units, (u) => u.block), [units]);
  const types = useMemo(() => distinct(units, (u) => u.type), [units]);
  const statuses = useMemo(() => distinct(units, (u) => u.status), [units]);

  const q = query.trim().toUpperCase();
  const rows = units.filter(
    (u) =>
      (!q || u.code.toUpperCase().includes(q)) &&
      (block === ALL || u.block === block) &&
      (type === ALL || u.type === type) &&
      (status === ALL || u.status === status),
  );
  const filtered = Boolean(q || block || type || status);

  return (
    <div className="qt-lookup">
      <div className="qt-filters">
        <label className="f">
          Tìm mã căn
          <input
            type="text"
            value={query}
            placeholder="VD: GA-0101"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="f">
          Block
          <select value={block} onChange={(e) => setBlock(e.target.value)}>
            <option value={ALL}>Tất cả</option>
            {blocks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          Loại căn
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value={ALL}>Tất cả</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          Trạng thái
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value={ALL}>Tất cả</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s} · {statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        {filtered ? (
          <button
            type="button"
            className="qt-link"
            onClick={() => {
              setQuery("");
              setBlock(ALL);
              setType(ALL);
              setStatus(ALL);
            }}
          >
            Xóa lọc
          </button>
        ) : null}
      </div>

      <div className="qt-table-wrap">
        <table className="qt-table qt-units">
          <thead>
            <tr>
              <th>Mã căn</th>
              <th>Block</th>
              <th className="num">Tầng</th>
              <th>Loại căn</th>
              <th className="num">Diện tích (m²)</th>
              <th className="num">Giá gốc (đồng)</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr
                key={u.code}
                className={`${u.code === selected ? "is-selected" : ""} ${u.status === "AVAILABLE" ? "" : "is-unavailable"}`}
                onClick={() => onSelect(u.code)}
              >
                <td>
                  <button
                    type="button"
                    className="qt-unit-pick"
                    aria-pressed={u.code === selected}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(u.code);
                    }}
                  >
                    {u.code}
                  </button>
                </td>
                <td>{u.block || "—"}</td>
                <td className="num">{u.floor ?? "—"}</td>
                <td>{u.type || "—"}</td>
                <td className="num">{formatDecimal(u.area)}</td>
                <td className="num">{formatVnd(u.basePrice)}</td>
                <td>
                  <span className={`qt-status qt-status-${u.status.toLowerCase() || "unknown"}`}>
                    {u.status || "?"} · {statusLabel(u.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="qt-empty">
            {units.length === 0
              ? "Bảng giá trống — nhập file Excel ở tab «Bảng giá & chính sách»."
              : "Không có căn nào khớp bộ lọc."}
          </p>
        ) : null}
      </div>
      <p className="sub qt-count">
        {rows.length}/{units.length} căn · bấm một dòng để lập báo giá
      </p>
    </div>
  );
}
