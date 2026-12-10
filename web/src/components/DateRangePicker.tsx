"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DayPicker, type DateRange } from "react-day-picker";
import { vi } from "react-day-picker/locale";
import { format, parseISO } from "date-fns";
import "react-day-picker/style.css";

function ymd(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

function parseYmd(s: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = parseISO(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function labelRange(from: string, to: string): string {
  try {
    const a = parseYmd(from);
    const b = parseYmd(to);
    if (!a || !b) return `${from} → ${to}`;
    return `${format(a, "dd/MM/yyyy")} → ${format(b, "dd/MM/yyyy")}`;
  } catch {
    return `${from} → ${to}`;
  }
}

type PopPos = { top: number; left: number; openUp: boolean };

/**
 * Popover date-range picker. Menu portals to body so `.filters` overflow
 * cannot clip the calendar.
 */
export function DateRangePicker({
  dateFrom,
  dateTo,
  onChange,
  active = false,
  idleLabel,
}: {
  dateFrom: string;
  dateTo: string;
  onChange: (next: { dateFrom: string; dateTo: string }) => void;
  /** Highlight when custom range (not 7/30/90 preset) is active. */
  active?: boolean;
  /** Shown on the trigger when the range is not applied. */
  idleLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<PopPos | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const selected: DateRange | undefined = {
    from: parseYmd(dateFrom),
    to: parseYmd(dateTo),
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  function updatePos() {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(300, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 320 && rect.top > spaceBelow;
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - popW - 8),
    );
    setPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      openUp,
    });
  }

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onScrollOrResize() {
      updatePos();
    }
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (rootRef.current?.contains(t)) return;
      if (popRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("resize", onScrollOrResize);
    // Capture scroll from any ancestor (main, shell-body, …)
    document.addEventListener("scroll", onScrollOrResize, true);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      document.removeEventListener("scroll", onScrollOrResize, true);
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function onSelect(range: DateRange | undefined) {
    if (!range?.from) return;
    const from = ymd(range.from);
    const to = range.to ? ymd(range.to) : from;
    onChange({ dateFrom: from, dateTo: to });
    if (range.from && range.to) setOpen(false);
  }

  const pop =
    open && mounted && pos
      ? createPortal(
          <div
            ref={popRef}
            className={`rdp-range-pop ${pos.openUp ? "up" : "down"}`}
            id={menuId}
            role="dialog"
            aria-label="Chọn khoảng ngày"
            style={{
              position: "fixed",
              top: pos.openUp ? undefined : pos.top,
              bottom: pos.openUp
                ? window.innerHeight - pos.top
                : undefined,
              left: pos.left,
            }}
          >
            <DayPicker
              mode="range"
              locale={vi}
              selected={selected}
              onSelect={onSelect}
              numberOfMonths={1}
              defaultMonth={selected?.from ?? selected?.to}
              className="rdp-brand"
            />
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      className={`rdp-range ${open ? "open" : ""} ${active ? "active" : ""}`}
      ref={rootRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`rdp-range-trigger ${active ? "on" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={menuId}
        aria-pressed={active}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="rdp-range-label">
          {!active && idleLabel ? idleLabel : labelRange(dateFrom, dateTo)}
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
          <path
            fill="currentColor"
            d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"
          />
        </svg>
      </button>
      {pop}
    </div>
  );
}
