"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ALL_PLATFORMS } from "@/lib/filters";
import type { Rule } from "@/lib/types";
import { RulesTable } from "./RulesTable";

function normalize(rule: Rule): Rule {
  return {
    ...rule,
    platforms:
      Array.isArray(rule.platforms) && rule.platforms.length > 0
        ? rule.platforms
        : [...ALL_PLATFORMS],
    aggregate: rule.aggregate !== false,
  };
}

function nextRuleId(rules: Rule[]): string {
  let max = 0;
  for (const r of rules) {
    const m = /^R(\d+)$/i.exec(r.rule_id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `R${String(max + 1).padStart(2, "0")}`;
}

/** Pencil icon for edit-mode toggle. */
function EditIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

/**
 * Edit KPI rules — edit mode gate, shared RulesTable, add/delete.
 */
export function RulesEditor({ initialRules }: { initialRules: Rule[] }) {
  const router = useRouter();
  const [rules, setRules] = useState(() => initialRules.map(normalize));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(ruleId: string, patch: Partial<Rule>) {
    if (!editing) return;
    setRules((prev) =>
      prev.map((r) => (r.rule_id === ruleId ? { ...r, ...patch } : r)),
    );
  }

  function togglePlatform(ruleId: string, platform: string) {
    if (!editing) return;
    setRules((prev) =>
      prev.map((r) => {
        if (r.rule_id !== ruleId) return r;
        const set = new Set(r.platforms);
        if (set.has(platform)) {
          if (set.size <= 1) return r;
          set.delete(platform);
        } else {
          set.add(platform);
        }
        const platforms = ALL_PLATFORMS.filter((p) => set.has(p));
        return {
          ...r,
          platforms,
          aggregate: platforms.length <= 1 ? true : r.aggregate,
        };
      }),
    );
  }

  function addRule() {
    if (!editing) return;
    const id = nextRuleId(rules);
    const blank: Rule = {
      rule_id: id,
      metric: "LIKE",
      post_type: null,
      min_per_day: 1,
      window_start: "00:00",
      window_end: "24:00",
      scope: "ALL_PLATFORMS",
      platforms: [...ALL_PLATFORMS],
      aggregate: true,
      effective_from: "2026-12-07",
      note: null,
    };
    setRules((prev) => [...prev, blank]);
  }

  function removeRule(ruleId: string) {
    if (!editing) return;
    if (rules.length <= 1) {
      alert("Cần giữ ít nhất 1 quy định.");
      return;
    }
    const ok = window.confirm(
      `Xóa quy định ${ruleId}? Thay đổi có hiệu lực khi Lưu.`,
    );
    if (!ok) return;
    setRules((prev) => prev.filter((r) => r.rule_id !== ruleId));
  }

  function cancelEdit() {
    setRules(initialRules.map(normalize));
    setEditing(false);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error ?? "Save failed");
      await fetch("/api/recompute", { method: "POST" });
      setEditing(false);
      router.refresh();
      alert("Đã lưu quy định và tính lại KPI");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div
        className="rules-toolbar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "12px 14px",
          borderBottom: "1px solid var(--line)",
        }}
      >
        <p className="sub" style={{ margin: 0 }}>
          {editing
            ? "Đang sửa — chỉnh chỉ tiêu, khung giờ (scroll), nền tảng, thêm/xóa rule."
            : "Chế độ xem — bật Sửa để thay đổi quy định."}
        </p>
        <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
          {editing ? (
            <>
              <button
                type="button"
                className="btn o"
                disabled={saving}
                onClick={cancelEdit}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={save}
              >
                {saving ? "Đang lưu…" : "Lưu & tính lại KPI"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setEditing(true)}
              title="Sửa quy định"
              aria-label="Sửa quy định"
            >
              <EditIcon />
              <span>Sửa</span>
            </button>
          )}
        </div>
      </div>

      <RulesTable
        rules={rules}
        editing={editing}
        handlers={{ update, togglePlatform, removeRule }}
      />

      <div
        style={{
          padding: 14,
          borderTop: "1px solid var(--line)",
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
        }}
      >
        <p className="sub" style={{ margin: 0, flex: 1 }}>
          Cộng dồn bật: min/ngày chung (1 việc). Tắt: mỗi nền đạt min (N việc).
          Xóa rule chỉ áp dụng sau khi Lưu. Mỗi lần lưu tạo phiên bản bộ cũ.
        </p>
        {editing ? (
          <button type="button" className="btn o" onClick={addRule}>
            + Thêm rule
          </button>
        ) : null}
      </div>
    </div>
  );
}
