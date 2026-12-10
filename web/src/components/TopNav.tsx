"use client";

import { useEffect, useRef, useState } from "react";
import { SoftLink } from "./SoftLink";

export type TopNavGroup = {
  label: string;
  active: boolean;
  items: {
    id: string;
    href: string;
    label: string;
    active: boolean;
  }[];
};

/**
 * Parent labels only. Child links open on hover or click.
 * A click pins the menu so it stays open after the pointer leaves;
 * hover switches groups and clears that pin.
 */
export function TopNav({ groups }: { groups: TopNavGroup[] }) {
  const navRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!navRef.current?.contains(event.target as Node)) {
        setOpen(null);
        setPinned(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(null);
        setPinned(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function show(label: string) {
    setOpen(label);
    setPinned(false);
  }

  function togglePin(label: string) {
    if (pinned && open === label) {
      setOpen(null);
      setPinned(false);
      return;
    }
    setOpen(label);
    setPinned(true);
  }

  return (
    <nav ref={navRef} className="topnav" aria-label="Điều hướng">
      {groups.map((group) => {
        const isOpen = open === group.label;
        return (
          <div
            key={group.label}
            className={`topnav-group ${group.active ? "has-active" : ""} ${isOpen ? "is-open" : ""}`}
            onMouseEnter={() => show(group.label)}
            onMouseLeave={() => {
              if (!(pinned && open === group.label)) setOpen(null);
            }}
          >
            <button
              type="button"
              className="topnav-parent"
              aria-expanded={isOpen}
              aria-haspopup="menu"
              onClick={() => togglePin(group.label)}
            >
              {group.label}
              <span className="topnav-caret" aria-hidden>
                {isOpen ? "▴" : "▾"}
              </span>
            </button>
            {isOpen ? (
              <div className="topnav-menu" role="menu">
                {group.items.map((item) => (
                  <SoftLink
                    key={item.id}
                    href={item.href}
                    role="menuitem"
                    className={`topnav-link ${item.active ? "active" : ""}`}
                    aria-current={item.active ? "page" : undefined}
                    onNavigate={() => {
                      setOpen(null);
                      setPinned(false);
                    }}
                  >
                    {item.label}
                  </SoftLink>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
