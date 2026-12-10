"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Title-bar export dropdown — CSV / Excel.
 * Scope is read server-side from cookies; only level/format go on the API URL.
 */
export function ExportMenu({
  level,
}: {
  level: "company" | "department" | "employee";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const csvHref = `/api/export?level=${level}&format=csv`;
  const xlsxHref = `/api/export?level=${level}&format=xlsx`;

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
