"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

/** Role entry screen — sets demo session cookie then enters /monitor. */
export default function RolePickerPage() {
  const sp = useSearchParams();
  const [brokerId, setBrokerId] = useState(sp.get("brokerId") || "MG002");
  const [departmentId, setDepartmentId] = useState(
    sp.get("departmentId") || "PKD01",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(
    role: "broker" | "manager" | "executive",
    extra: Record<string, string> = {},
  ) {
    setBusy(true);
    setError(null);

    const sessionBody: {
      role: string;
      brokerId?: string;
      departmentId?: string;
    } = { role };
    if (role === "broker") {
      sessionBody.brokerId = extra.brokerId || brokerId;
    }
    if (role === "manager") {
      sessionBody.departmentId = extra.departmentId || departmentId;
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
        setError(body?.error || "Không tạo được phiên");
        setBusy(false);
        return;
      }
    } catch {
      setError("Không kết nối được máy chủ");
      setBusy(false);
      return;
    }

    // Fresh filters on entry — keep session identity + defaults
    const next = new URLSearchParams();
    next.set("role", role);
    next.set("pilot", extra.pilot ?? "1");
    next.set("dateFrom", "2026-12-07");
    next.set("dateTo", "2026-12-09");
    Object.entries(extra).forEach(([k, v]) => {
      if (k === "pilot") return;
      next.set(k, v);
    });
    if (role === "broker") next.set("brokerId", sessionBody.brokerId!);
    if (role === "manager") {
      next.set("departmentId", sessionBody.departmentId!);
      next.set("filterDept", sessionBody.departmentId!);
    }

    // Full navigation so middleware sees the new cookie
    window.location.assign(`/monitor?${next.toString()}`);
  }

  return (
    <div className="wrap" style={{ maxWidth: 1100, paddingTop: 48 }}>
      <div className="brand" style={{ color: "var(--brand)", marginBottom: 8 }}>
        AVI REALTY
        <span style={{ color: "var(--muted)" }}>Giám sát truyền thông</span>
      </div>
      <div className="tr">
        <h1>Chọn vai trò</h1>
      </div>

      {error ? (
        <p className="sub" style={{ color: "var(--miss)", marginBottom: 12 }}>
          {error}
        </p>
      ) : null}

      <div className="role-grid">
        <div className="role-card">
          <h2>Nhân viên</h2>
          <p className="sub">KPI cá nhân và nộp minh chứng.</p>
          <label className="f">
            Nhân viên
            <select
              value={brokerId}
              disabled={busy}
              onChange={(e) => setBrokerId(e.target.value)}
            >
              <option value="MG001">MG001 · Môi giới mẫu 001</option>
              <option value="MG002">MG002 · Môi giới mẫu 002</option>
              <option value="MG008">MG008 · Môi giới mẫu 008</option>
            </select>
          </label>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => go("broker", { brokerId })}
          >
            {busy ? "Đang vào…" : "Vào Giám sát KPI"}
          </button>
        </div>

        <div className="role-card">
          <h2>Trưởng phòng</h2>
          <p className="sub">Giám sát phòng và duyệt minh chứng.</p>
          <label className="f">
            Phòng
            <select
              value={departmentId}
              disabled={busy}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="PKD01">PKD01 · Phòng kinh doanh 01</option>
              <option value="PKD02">PKD02 · Phòng kinh doanh 02</option>
            </select>
          </label>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              go("manager", {
                departmentId,
                filterDept: departmentId,
              })
            }
          >
            {busy ? "Đang vào…" : "Vào Giám sát KPI"}
          </button>
        </div>

        <div className="role-card">
          <h2>Ban điều hành</h2>
          <p className="sub">Toàn hệ thống, quy định và dữ liệu.</p>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => go("executive")}
          >
            {busy ? "Đang vào…" : "Vào Giám sát KPI"}
          </button>
        </div>
      </div>
    </div>
  );
}
