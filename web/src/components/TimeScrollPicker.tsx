"use client";

import { useEffect, useId, useRef, useState } from "react";

const HOURS_START = Array.from({ length: 24 }, (_, i) => i); // 0–23
const HOURS_END = Array.from({ length: 25 }, (_, i) => i); // 0–24 (24:00 = end of day)
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parseValue(value: string | null | undefined): { h: number; m: number } {
  if (!value) return { h: 0, m: 0 };
  if (value === "24:00") return { h: 24, m: 0 };
  const [hs, ms] = value.split(":");
  const h = Number(hs);
  const m = Number(ms);
  if (Number.isNaN(h) || Number.isNaN(m)) return { h: 0, m: 0 };
  return { h, m: MINUTES.includes(m) ? m : Math.round(m / 5) * 5 };
}

function formatHm(h: number, m: number) {
  if (h >= 24) return "24:00";
  return `${pad(h)}:${pad(m)}`;
}

/**
 * Scroll-wheel HH:mm picker — no free-text typing.
 * `allowEndOfDay` enables 24:00 (for window_end).
 */
export function TimeScrollPicker({
  value,
  onChange,
  allowEndOfDay = false,
  disabled = false,
  "aria-label": ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (next: string) => void;
  allowEndOfDay?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minuteRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const parsed = parseValue(value);
  const [draftH, setDraftH] = useState(parsed.h);
  const [draftM, setDraftM] = useState(parsed.m);

  const hours = allowEndOfDay ? HOURS_END : HOURS_START;
  const display = value || "—";

  useEffect(() => {
    if (!open) return;
    const next = parseValue(value);
    setDraftH(next.h);
    setDraftM(next.m);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const scrollTo = (el: HTMLDivElement | null, index: number) => {
      if (!el) return;
      const item = el.children[index] as HTMLElement | undefined;
      item?.scrollIntoView({ block: "center" });
    };
    const hIdx = hours.indexOf(draftH >= 24 && allowEndOfDay ? 24 : draftH);
    const mIdx = MINUTES.indexOf(draftM);
    requestAnimationFrame(() => {
      scrollTo(hourRef.current, Math.max(0, hIdx));
      scrollTo(minuteRef.current, Math.max(0, mIdx));
    });
  }, [open, draftH, draftM, hours, allowEndOfDay]);

  function commit(h: number, m: number) {
    const safeH = allowEndOfDay && h >= 24 ? 24 : Math.min(23, Math.max(0, h));
    const safeM = safeH === 24 ? 0 : m;
    setDraftH(safeH);
    setDraftM(safeM);
    onChange(formatHm(safeH, safeM));
  }

  return (
    <div className="time-scroll" ref={rootRef}>
      <button
        type="button"
        className="time-scroll-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={id}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        {display}
      </button>
      {open ? (
        <div className="time-scroll-panel" id={id} role="dialog" aria-label="Chọn giờ">
          <div className="time-scroll-wheels">
            <div className="time-scroll-col" ref={hourRef} aria-label="Giờ">
              {hours.map((h) => {
                const active = draftH === h || (h === 24 && draftH >= 24);
                return (
                  <button
                    key={h}
                    type="button"
                    className={`time-scroll-item ${active ? "on" : ""}`}
                    onClick={() => commit(h, h === 24 ? 0 : draftM)}
                  >
                    {pad(h)}
                  </button>
                );
              })}
            </div>
            <div className="time-scroll-sep" aria-hidden>
              :
            </div>
            <div
              className="time-scroll-col"
              ref={minuteRef}
              aria-label="Phút"
              aria-disabled={draftH >= 24}
            >
              {MINUTES.map((m) => {
                const locked = draftH >= 24;
                const active = !locked && draftM === m;
                return (
                  <button
                    key={m}
                    type="button"
                    className={`time-scroll-item ${active ? "on" : ""}`}
                    disabled={locked}
                    onClick={() => !locked && commit(draftH, m)}
                  >
                    {pad(m)}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            className="btn o time-scroll-done"
            onClick={() => setOpen(false)}
          >
            Xong
          </button>
        </div>
      ) : null}
    </div>
  );
}
