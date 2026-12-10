"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { invalidateFilterOptionsCache } from "@/lib/filterOptionsCache";

export function ImportPanel() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<"recompute" | "reset" | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showPasswordModal) return;
    const t = window.setTimeout(() => passwordRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [showPasswordModal]);

  async function reimport() {
    setBusy("recompute");
    setMsg("");
    try {
      const res = await fetch("/api/recompute", { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        setMsg(json.error ?? "Không thể nhập dữ liệu");
        return;
      }
      setMsg(
        `Đã cập nhật KPI: ${json.rows} dòng · kỳ ${json.dates?.join(", ")}.`,
      );
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Lỗi mạng khi tính KPI");
    } finally {
      setBusy(null);
    }
  }

  function openResetModal() {
    setPassword("");
    setPasswordError("");
    setMsg("");
    setShowPasswordModal(true);
  }

  function closeResetModal() {
    if (busy === "reset") return;
    setShowPasswordModal(false);
    setPassword("");
    setPasswordError("");
  }

  async function confirmHardReset(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) {
      setPasswordError("Nhập mật khẩu để tiếp tục.");
      passwordRef.current?.focus();
      return;
    }

    setPasswordError("");
    setBusy("reset");
    setMsg("Đang gỡ dữ liệu phát sinh và tính lại KPI…");
    try {
      const res = await fetch("/api/reset-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        signal: AbortSignal.timeout(300_000),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        brokers?: number;
        accounts?: number;
        interactions?: number;
        posts?: number;
        evidence?: number;
        scoreRows?: number;
        mode?: string;
        removedSubmissions?: number;
        removedEvents?: number;
      } | null;
      if (!res.ok || !json?.ok) {
        const err =
          json?.error ??
          `Hard reset thất bại (HTTP ${res.status}). Bấm lại để seed tiếp.`;
        if (res.status === 401) {
          setPasswordError(err);
          setMsg("");
          return;
        }
        setShowPasswordModal(false);
        setMsg(err);
        return;
      }
      setShowPasswordModal(false);
      setPassword("");
      setMsg(
        json.mode === "overlay"
          ? `Đã gỡ ${json.removedSubmissions ?? 0} hồ sơ mới và ${json.removedEvents ?? 0} event phát sinh. Nhật ký gốc giữ nguyên. KPI ${json.scoreRows} dòng.`
          : `Đã khôi phục fixture: ${json.brokers} MG · ${json.accounts} TK · ${json.interactions} tương tác · ${json.posts} bài · ${json.evidence} minh chứng · KPI ${json.scoreRows} dòng.`,
      );
      invalidateFilterOptionsCache();
      router.refresh();
    } catch (err) {
      const aborted =
        err instanceof DOMException &&
        (err.name === "TimeoutError" || err.name === "AbortError");
      setShowPasswordModal(false);
      setMsg(
        aborted
          ? "Reset bị timeout/gián đoạn sau khi có thể đã xóa DB. Bấm Hard reset lại để seed fixture (an toàn)."
          : err instanceof Error
            ? err.message
            : "Lỗi mạng khi hard reset",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 720 }}>
      <div className="card">
        <h2>Nhật ký hoạt động</h2>
        <label className="f" style={{ marginTop: 12 }}>
          Loại dữ liệu
          <select defaultValue="logs">
            <option value="logs">Nhật ký tương tác & đăng bài</option>
            <option value="brokers">Danh mục môi giới và tài khoản</option>
            <option value="posts">Bài công ty</option>
          </select>
        </label>
        <div
          style={{
            marginTop: 14,
            border: "1px dashed var(--line)",
            borderRadius: 12,
            padding: 24,
            textAlign: "center",
            color: "var(--muted)",
            fontSize: 14,
          }}
        >
          Kéo thả .xlsx / .csv hoặc dùng nguồn đã đồng bộ
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button
            className="btn"
            type="button"
            disabled={!!busy}
            onClick={reimport}
          >
            {busy === "recompute" ? "Đang xử lý…" : "Nhập lại & tính KPI"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Khôi phục dữ liệu gốc</h2>
        <p className="sub" style={{ marginTop: 8 }}>
          Dữ liệu gốc giữ nguyên (nhật ký, danh mục, hồ sơ S01–S16). Chỉ xóa
          phần phát sinh: hồ sơ nộp mới, event EV-/PV-, và đưa quy định về bản
          fixture. Cần mật khẩu.
        </p>
        <button
          className="btn o"
          type="button"
          disabled={!!busy}
          onClick={openResetModal}
          style={{ marginTop: 14, borderColor: "#b42318", color: "#b42318" }}
        >
          {busy === "reset" ? "Đang khôi phục…" : "Hard reset dữ liệu gốc"}
        </button>
      </div>

      {msg ? <p className="note">{msg}</p> : null}

      {showPasswordModal ? (
        <div
          className="reset-modal-backdrop"
          role="presentation"
          onClick={closeResetModal}
        >
          <div
            className="reset-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
            onClick={(ev) => ev.stopPropagation()}
          >
            <h3 id="reset-modal-title">Xác nhận hard reset</h3>
            <p className="sub">
              Nhập mật khẩu để xóa dữ liệu hiện tại và seed lại fixture gốc.
              Quá trình có thể mất 1–2 phút — đừng đóng tab.
            </p>
            <form onSubmit={confirmHardReset}>
              <label className="f" style={{ marginTop: 14 }}>
                Mật khẩu
                <input
                  ref={passwordRef}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  disabled={busy === "reset"}
                  onChange={(ev) => {
                    setPassword(ev.target.value);
                    setPasswordError("");
                  }}
                  placeholder="Nhập mật khẩu…"
                />
              </label>
              {passwordError ? (
                <p className="reset-modal-error">{passwordError}</p>
              ) : null}
              <div className="reset-modal-actions">
                <button
                  type="button"
                  className="btn o"
                  disabled={busy === "reset"}
                  onClick={closeResetModal}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn"
                  disabled={busy === "reset"}
                  style={{ borderColor: "#b42318", background: "#b42318" }}
                >
                  {busy === "reset" ? "Đang khôi phục…" : "Xác nhận reset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
