"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  navGroupsForRole,
  type NavGroup,
  type ScreenId,
} from "@/lib/access";
import { withFilters } from "@/lib/filters";
import type { DemoRole } from "@/lib/types";

const LS_SIDEBAR = "avi.sidebar.collapsed";
const LS_GROUPS = "avi.sidebar.groups";

function groupKey(label: string) {
  return label;
}

/**
 * Tree sidebar: collapse whole rail + expand/collapse each nav branch.
 */
export function SidebarNav({
  role,
  active,
  query,
}: {
  role: DemoRole;
  active: ScreenId;
  query: string;
}) {
  const searchParams = useMemo(() => new URLSearchParams(query), [query]);
  const groups = navGroupsForRole(role);

  const [railCollapsed, setRailCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const rail = localStorage.getItem(LS_SIDEBAR);
      const raw = localStorage.getItem(LS_GROUPS);
      const saved = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      const next: Record<string, boolean> = {};
      for (const g of groups) {
        const key = groupKey(g.label);
        const hasActive = g.items.some((i) => i.id === active);
        next[key] = saved[key] ?? true;
        if (hasActive) next[key] = true;
      }
      setOpen(next);
      setRailCollapsed(rail === "1");
    } catch {
      const next: Record<string, boolean> = {};
      for (const g of groups) next[groupKey(g.label)] = true;
      setOpen(next);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    for (const g of groups) {
      if (g.items.some((i) => i.id === active)) {
        setOpen((prev) => {
          if (prev[groupKey(g.label)]) return prev;
          const next = { ...prev, [groupKey(g.label)]: true };
          localStorage.setItem(LS_GROUPS, JSON.stringify(next));
          return next;
        });
      }
    }
  }, [active, groups, ready]);

  function toggleRail() {
    setRailCollapsed((v) => {
      const next = !v;
      localStorage.setItem(LS_SIDEBAR, next ? "1" : "0");
      return next;
    });
  }

  function toggleGroup(label: string) {
    setOpen((prev) => {
      const next = { ...prev, [label]: !prev[label] };
      localStorage.setItem(LS_GROUPS, JSON.stringify(next));
      return next;
    });
  }

  return (
    <aside className={`sidebar ${railCollapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-top">
        <button
          type="button"
          className="sidebar-toggle"
          onClick={toggleRail}
          title={railCollapsed ? "Mở menu" : "Thu gọn menu"}
          aria-expanded={!railCollapsed}
          aria-label={railCollapsed ? "Mở menu" : "Thu gọn menu"}
        >
          {railCollapsed ? "»" : "«"}
        </button>
        {!railCollapsed ? <span className="sidebar-top-label">Menu</span> : null}
      </div>

      <nav className="sidebar-nav" aria-label="Điều hướng">
        {groups.map((group) => (
          <TreeBranch
            key={group.label}
            group={group}
            active={active}
            searchParams={searchParams}
            expanded={ready ? !!open[groupKey(group.label)] : true}
            collapsedRail={railCollapsed}
            onToggle={() => toggleGroup(groupKey(group.label))}
          />
        ))}
      </nav>
    </aside>
  );
}

function TreeBranch({
  group,
  active,
  searchParams,
  expanded,
  collapsedRail,
  onToggle,
}: {
  group: NavGroup;
  active: ScreenId;
  searchParams: URLSearchParams;
  expanded: boolean;
  collapsedRail: boolean;
  onToggle: () => void;
}) {
  const hasActive = group.items.some((i) => i.id === active);
  const open = collapsedRail ? hasActive : expanded;

  return (
    <div
      className={`tree-branch ${open ? "is-open" : ""} ${hasActive ? "has-active" : ""}`}
    >
      <button
        type="button"
        className="tree-branch-toggle"
        onClick={onToggle}
        aria-expanded={open}
        title={group.label}
      >
        <span className="tree-chev" aria-hidden>
          {open ? "▾" : "▸"}
        </span>
        {!collapsedRail ? (
          <span className="tree-branch-label">{group.label}</span>
        ) : null}
      </button>

      {open ? (
        <ul className="tree-leaves">
          {group.items.map((item) => (
            <li key={item.id}>
              <Link
                href={withFilters(item.href, searchParams)}
                className={`sidebar-link tree-leaf ${item.id === active ? "active" : ""}`}
                title={item.label}
              >
                <span className="tree-rail" aria-hidden />
                {!collapsedRail ? item.label : item.label.slice(0, 1)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
