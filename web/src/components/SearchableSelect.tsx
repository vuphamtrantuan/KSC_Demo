"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export type SelectOption = { value: string; label: string };

type MenuPos = {
  top: number;
  left: number;
  width: number;
  openUp: boolean;
};

/**
 * Combobox with type-to-filter. Empty value = "Tất cả".
 * Menu portals to document.body so overflow parents cannot clip it.
 */
export function SearchableSelect({
  value,
  options,
  allLabel = "Tất cả",
  onChange,
  disabled,
  loading,
  "aria-label": ariaLabel,
}: {
  value: string;
  options: SelectOption[];
  allLabel?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Show skeleton placeholder while options load. */
  loading?: boolean;
  "aria-label"?: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState<MenuPos | null>(null);
  const [mounted, setMounted] = useState(false);

  const selected = options.find((o) => o.value === value);
  // Keep the selected id visible while options load (avoid empty → "Tất cả" look).
  const display = open ? query : selected?.label ?? (value || "");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  useEffect(() => {
    setMounted(true);
  }, []);

  function updatePos() {
    const el = controlRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.max(rect.width, 220);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 280 && rect.top > spaceBelow;
    setPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - width - 8),
      width,
      openUp,
    });
  }

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePos();
    function onScrollOrResize() {
      updatePos();
    }
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
      setQuery("");
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function openList() {
    if (disabled || loading) return;
    setQuery("");
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function pick(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  // Stable shell + shimmer — avoid remount jank when options arrive
  if (loading) {
    return (
      <div
        className="ss ss-skeleton"
        aria-busy="true"
        aria-label={ariaLabel}
      >
        <div className="ss-control ss-control-skeleton">
          <span className="ss-skel-bar" />
        </div>
      </div>
    );
  }

  const menu =
    mounted && open && pos
      ? createPortal(
          <ul
            id={listId}
            ref={menuRef}
            className="ss-list ss-list-portal"
            role="listbox"
            style={
              pos.openUp
                ? {
                    position: "fixed",
                    bottom: window.innerHeight - pos.top,
                    left: pos.left,
                    width: pos.width,
                    maxHeight: 280,
                  }
                : {
                    position: "fixed",
                    top: pos.top,
                    left: pos.left,
                    width: pos.width,
                    maxHeight: 280,
                  }
            }
          >
            <li role="option" aria-selected={!value}>
              <button type="button" onClick={() => pick("")}>
                {allLabel}
              </button>
            </li>
            {filtered.length === 0 ? (
              <li className="ss-empty">Không có kết quả</li>
            ) : (
              filtered.map((o) => (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={o.value === value}
                >
                  <button
                    type="button"
                    className={o.value === value ? "on" : undefined}
                    onClick={() => pick(o.value)}
                  >
                    {o.label}
                  </button>
                </li>
              ))
            )}
          </ul>,
          document.body,
        )
      : null;

  return (
    <div
      className={`ss ${open ? "open" : ""} ${disabled ? "disabled" : ""}`}
      ref={rootRef}
    >
      <div className="ss-control" ref={controlRef} onClick={openList}>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          disabled={disabled}
          placeholder={allLabel}
          value={display}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => {
            if (!disabled) {
              setQuery("");
              setOpen(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (filtered[0]) pick(filtered[0].value);
              else if (!query.trim()) pick("");
            }
          }}
        />
        {value && !open ? (
          <button
            type="button"
            className="ss-clear"
            aria-label="Xóa lọc"
            onClick={(e) => {
              e.stopPropagation();
              pick("");
            }}
          >
            ×
          </button>
        ) : (
          <span className="ss-chev" aria-hidden>
            ▾
          </span>
        )}
      </div>
      {menu}
    </div>
  );
}
