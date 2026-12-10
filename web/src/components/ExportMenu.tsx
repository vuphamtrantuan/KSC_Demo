"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Title-bar export dropdown — CSV / Excel.
 */
export function ExportMenu({
  level,
}: {
  level: "company" | "department" | "employee";
}) {
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const pilot = (searchParams.get("pilot") ?? "1") === "1" ? "1" : "0";
  const dateFrom = searchParams.get("dateFrom") ?? "2026-12-07";
  const dateTo = searchParams.get("dateTo") ?? "2026-12-09";
  const broker = searchParams.get("broker") ?? "";

  const qs = new URLSearchParams({
    level,
    pilot,
    dateFrom,
    dateTo,
  });
  if (broker) qs.set("broker", broker);

  const csvHref = `/api/export?${qs.toString()}&format=csv`;
  const xlsxHref = `/api/export?${qs.toString()}&format=xlsx`;

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`export-menu ${open ? "open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="export-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          className="export-menu-ico"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          aria-hidden
        >
          <path
            fill="currentColor"
            d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"
          />
        </svg>
        <span>Xuất File</span>
        <svg
          className="export-menu-chev"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          aria-hidden
        >
          <path fill="currentColor" d="M7 10l5 5 5-5H7z" />
        </svg>
      </button>
      {open ? (
        <ul className="export-menu-list" id={menuId} role="menu">
          <li role="none">
            <a
              role="menuitem"
              className="export-menu-item"
              href={csvHref}
              onClick={() => setOpen(false)}
            >
              <span className="export-menu-item-label">CSV</span>
              <span className="export-menu-item-hint">.csv</span>
            </a>
          </li>
          <li role="none">
            <a
              role="menuitem"
              className="export-menu-item"
              href={xlsxHref}
              onClick={() => setOpen(false)}
            >
              <span className="export-menu-item-label">Excel</span>
              <span className="export-menu-item-hint">.xlsx</span>
            </a>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
