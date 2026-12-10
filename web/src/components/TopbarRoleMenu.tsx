"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ROLE_LABEL,
  canAccess,
  homeForRole,
  type ScreenId,
} from "@/lib/access";
import type { DemoRole } from "@/lib/types";

const BROKER_OPTIONS = [
  { id: "MG001", label: "MG001 · Môi giới mẫu 001" },
  { id: "MG002", label: "MG002 · Môi giới mẫu 002" },
  { id: "MG008", label: "MG008 · Môi giới mẫu 008" },
] as const;

const DEPT_OPTIONS = [
  { id: "PKD01", label: "PKD01 · Phòng kinh doanh 01" },
  { id: "PKD02", label: "PKD02 · Phòng kinh doanh 02" },
] as const;

const PATH_TO_SCREEN: Record<string, ScreenId> = {
  "/monitor": "monitor",
  "/company": "company",
  "/department": "department",
  "/employee": "employee",
  "/records": "records",
  "/submit": "submit",
  "/queue": "queue",
  "/catalog": "catalog",
  "/import": "import",
  "/rules": "rules",
  "/audit": "audit",
};

type SwitchTarget =
  | { role: "executive" }
  | { role: "manager"; departmentId: string }
  | { role: "broker"; brokerId: string };

/**
 * Topbar role badge → dropdown. Sets demo session cookie then reloads in-app
 * (no trip back to the role-picker page).
 */
export function TopbarRoleMenu({
  role,
  brokerId,
  departmentId,
}: {
  role: DemoRole;
  brokerId?: string;
  departmentId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const badge =
    role === "manager" && departmentId
      ? `${ROLE_LABEL.manager} · ${departmentId}`
      : role === "broker" && brokerId
        ? `${ROLE_LABEL.broker} · ${brokerId}`
        : ROLE_LABEL[role];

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

  /**
   * Persist session cookie then full-navigate so middleware sees the cookie
   * and chat/session keys refresh for the new role.
   */
  async function switchTo(target: SwitchTarget) {
    if (busy) return;
    const sameRole =
      target.role === role &&
      (target.role === "executive" ||
        (target.role === "manager" &&
          target.departmentId === (departmentId || "")) ||
        (target.role === "broker" && target.brokerId === (brokerId || "")));
    if (sameRole) {
      setOpen(false);
      return;
    }

    setBusy(true);
    setError(null);

    const sessionBody: {
      role: string;
      brokerId?: string;
      departmentId?: string;
    } = { role: target.role };
    if (target.role === "broker") sessionBody.brokerId = target.brokerId;
    if (target.role === "manager") {
      sessionBody.departmentId = target.departmentId;
    }

    try {
      const res = await fetch("/api/demo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sessionBody),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(body?.error || "Không đổi được vai trò");
        setBusy(false);
        return;
      }
    } catch {
      setError("Không kết nối được máy chủ");
      setBusy(false);
      return;
    }

    const next = new URLSearchParams();
    next.set("role", target.role);
    next.set("pilot", "1");
    next.set("dateFrom", "2026-12-07");
    next.set("dateTo", "2026-12-09");
    if (target.role === "broker") next.set("brokerId", target.brokerId);
    if (target.role === "manager") {
      next.set("departmentId", target.departmentId);
      next.set("filterDept", target.departmentId);
    }

    const path = window.location.pathname;
    const screen = PATH_TO_SCREEN[path];
    const stay =
      screen && canAccess(target.role, screen) ? path : homeForRole(target.role);

    window.location.assign(`${stay}?${next.toString()}`);
  }

  return (
    <div
      className={`topbar-role-menu ${open ? "open" : ""} ${busy ? "is-busy" : ""}`}
      ref={rootRef}
    >
      <button
        type="button"
        className="topbar-role-badge"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title="Đổi vai trò"
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="topbar-role-label">{badge}</span>
        <span className="topbar-role-caret" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <div className="topbar-role-panel" id={menuId} role="menu">
          <p className="topbar-role-panel-title">Đổi vai trò</p>

          <button
            type="button"
            role="menuitem"
            className={`topbar-role-option ${role === "executive" ? "is-active" : ""}`}
            disabled={busy}
            onClick={() => switchTo({ role: "executive" })}
          >
            <span className="topbar-role-option-label">Ban điều hành</span>
            <span className="topbar-role-option-hint">Toàn hệ thống</span>
          </button>

          <div className="topbar-role-group">
            <div className="topbar-role-group-label">Trưởng phòng</div>
            {DEPT_OPTIONS.map((dept) => {
              const active =
                role === "manager" && departmentId === dept.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  role="menuitem"
                  className={`topbar-role-option ${active ? "is-active" : ""}`}
                  disabled={busy}
                  onClick={() =>
                    switchTo({ role: "manager", departmentId: dept.id })
                  }
                >
                  <span className="topbar-role-option-label">{dept.label}</span>
                </button>
              );
            })}
          </div>

          <div className="topbar-role-group">
            <div className="topbar-role-group-label">Nhân viên</div>
            {BROKER_OPTIONS.map((broker) => {
              const active = role === "broker" && brokerId === broker.id;
              return (
                <button
                  key={broker.id}
                  type="button"
                  role="menuitem"
                  className={`topbar-role-option ${active ? "is-active" : ""}`}
                  disabled={busy}
                  onClick={() =>
                    switchTo({ role: "broker", brokerId: broker.id })
                  }
                >
                  <span className="topbar-role-option-label">
                    {broker.label}
                  </span>
                </button>
              );
            })}
          </div>

          {error ? <p className="topbar-role-error">{error}</p> : null}
          {busy ? (
            <p className="topbar-role-busy" role="status">
              Đang đổi…
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
