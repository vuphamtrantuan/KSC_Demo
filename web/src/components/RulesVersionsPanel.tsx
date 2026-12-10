"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { findActiveVersionId, versionListLabel } from "@/lib/rulesVersions";
import type { Rule, RulesVersion } from "@/lib/types";
import { RulesTable } from "./RulesTable";

function formatWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Green check for the version matching live rules. */
function ActiveTick() {
  return (
    <span
      className="rules-version-active"
      title="Đang áp dụng"
      aria-label="Đang áp dụng"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </span>
  );
}

/**
 * Version history for KPI rules — click to preview (read-only) and restore.
 * Green tick marks the snapshot that matches the live rules set.
 */
export function RulesVersionsPanel({
  versions,
  liveRules,
}: {
  versions: RulesVersion[];
  liveRules: Rule[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [restoring, setRestoring] = useState(false);

  const activeId = useMemo(
    () => findActiveVersionId(versions, liveRules),
    [versions, liveRules],
  );

  const selected = useMemo(
    () => versions.find((v) => v.id === selectedId) ?? null,
    [versions, selectedId],
  );

  async function restore() {
    if (!selected) return;
    const ok = window.confirm(
      `Phục hồi v${selected.version_no}? Bộ đang áp dụng sẽ được lưu thành phiên bản mới.`,
    );
    if (!ok) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/rules/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: selected.id }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error ?? "Restore failed");
      setSelectedId(null);
      router.refresh();
      alert(
        `Đã phục hồi v${json.restored_version_no}. Bộ cũ lưu thành v${json.archived_version_no}.`,
      );
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section
      className="card"
      style={{ marginTop: 16, padding: 0, overflow: "hidden" }}
    >
      <div
        style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}
      >
        <h2 style={{ margin: 0 }}>Phiên bản quy định</h2>
        <p className="sub" style={{ margin: "6px 0 0" }}>
          Tick xanh = bộ đang áp dụng. Click một dòng để xem. Phục hồi lưu bộ
          hiện tại thành version mới rồi áp dụng bản đã chọn.
        </p>
      </div>

      <div className="tw" style={{ border: "none" }}>
        <table className="data">
          <thead>
            <tr>
              <th style={{ width: 44 }} aria-label="Trạng thái" />
              <th>Version</th>
              <th>Ngày giờ</th>
              <th>Nội dung</th>
            </tr>
          </thead>
          <tbody>
            {versions.length === 0 ? (
              <tr>
                <td colSpan={4} className="sub">
                  Chưa có phiên bản lưu.
                </td>
              </tr>
            ) : (
              versions.map((v) => {
                const isActive = v.id === activeId;
                return (
                  <tr
                    key={v.id}
                    className={`rules-version-row ${selectedId === v.id ? "on" : ""} ${isActive ? "is-active" : ""}`}
                    tabIndex={0}
                    onClick={() => setSelectedId(v.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(v.id);
                      }
                    }}
                  >
                    <td className="rules-version-tick">
                      {isActive ? <ActiveTick /> : null}
                    </td>
                    <td className="nm">v{v.version_no}</td>
                    <td>{formatWhen(v.created_at)}</td>
                    <td>{versionListLabel(v.summary)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="rules-version-detail">
          <div className="rules-version-detail-head">
            <div>
              <strong>v{selected.version_no}</strong>
              {selected.id === activeId ? (
                <span className="rules-version-active-label">Đang áp dụng</span>
              ) : null}
              <span className="sub" style={{ marginLeft: 10 }}>
                {formatWhen(selected.created_at)} · chỉ xem
              </span>
              <p className="sub" style={{ margin: "4px 0 0" }}>
                {versionListLabel(selected.summary)}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn o"
                disabled={restoring}
                onClick={() => setSelectedId(null)}
              >
                Đóng
              </button>
              <button
                type="button"
                className="btn"
                disabled={restoring || selected.id === activeId}
                onClick={restore}
              >
                {restoring ? "Đang phục hồi…" : "Phục hồi"}
              </button>
            </div>
          </div>
          <RulesTable rules={selected.rules} editing={false} />
        </div>
      ) : null}
    </section>
  );
}
