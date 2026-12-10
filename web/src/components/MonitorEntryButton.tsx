"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DEFAULT_MONITOR_SESSION,
  resetMonitorUi,
} from "@/lib/monitorEntry";
import type { SessionContext } from "@/lib/types";

/**
 * Enter Giám sát truyền thông without a role gate: resume the current demo
 * session if one exists, otherwise start as Ban điều hành. Roles are switched
 * later from the topbar badge.
 */
export function MonitorEntryButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Ensure session + scope cookies, then navigate (middleware sees the cookie). */
  async function enter() {
    setBusy(true);
    setError(null);
    try {
      const current = await fetch("/api/demo-session");
      let session: SessionContext | null = current.ok
        ? ((await current.json()) as { session: SessionContext | null }).session
        : null;

      if (!session) {
        const res = await fetch("/api/demo-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(DEFAULT_MONITOR_SESSION),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          setError(body?.error || "Không tạo được phiên");
          setBusy(false);
          return;
        }
        session = DEFAULT_MONITOR_SESSION;
      }

      resetMonitorUi(session);
      router.push("/monitor");
    } catch {
      setError("Không kết nối được máy chủ");
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={enter}>
        {busy ? "Đang vào…" : "Vào Giám sát truyền thông"}
      </button>
      {error ? (
        <p className="sub portal-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
