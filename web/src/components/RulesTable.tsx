"use client";

import { ALL_PLATFORMS } from "@/lib/filters";
import type { Rule } from "@/lib/types";
import { PlatformIcon, platformLabel } from "./PlatformIcon";
import { TimeScrollPicker } from "./TimeScrollPicker";

/** Trash icon for delete rule. */
function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export type RulesTableHandlers = {
  update: (ruleId: string, patch: Partial<Rule>) => void;
  togglePlatform: (ruleId: string, platform: string) => void;
  removeRule: (ruleId: string) => void;
};

/**
 * Shared rules grid — editable when `editing`, otherwise read-only display.
 */
export function RulesTable({
  rules,
  editing = false,
  handlers,
}: {
  rules: Rule[];
  editing?: boolean;
  handlers?: RulesTableHandlers;
}) {
  return (
    <div className="tw" style={{ border: "none" }}>
      <table className="data">
        <thead>
          <tr>
            <th>Rule</th>
            <th>Metric</th>
            <th>Post type</th>
            <th>Min/ngày</th>
            <th>Start</th>
            <th>End</th>
            <th>Nền tảng</th>
            <th>Cộng dồn</th>
            <th>Hiệu lực từ</th>
            {editing ? <th aria-label="Xóa" /> : null}
          </tr>
        </thead>
        <tbody>
          {rules.map((r) => {
            const platforms =
              Array.isArray(r.platforms) && r.platforms.length > 0
                ? r.platforms
                : [...ALL_PLATFORMS];
            const multi = platforms.length > 1;
            const aggOn = r.aggregate !== false || !multi;
            return (
              <tr key={r.rule_id}>
                <td className="nm">{r.rule_id}</td>
                <td>
                  {editing && handlers ? (
                    <select
                      value={r.metric}
                      onChange={(e) =>
                        handlers.update(r.rule_id, {
                          metric: e.target.value,
                          post_type:
                            e.target.value === "POST"
                              ? r.post_type === "COMPANY_ADAPTED" ||
                                r.post_type === "SELF_CREATED"
                                ? r.post_type
                                : "COMPANY_ADAPTED"
                              : null,
                        })
                      }
                    >
                      <option value="LIKE">LIKE</option>
                      <option value="SHARE">SHARE</option>
                      <option value="COMMENT">COMMENT</option>
                      <option value="POST">POST</option>
                    </select>
                  ) : (
                    r.metric
                  )}
                </td>
                <td>
                  {editing && handlers && r.metric === "POST" ? (
                    <select
                      value={
                        r.post_type === "SELF_CREATED"
                          ? "SELF_CREATED"
                          : "COMPANY_ADAPTED"
                      }
                      onChange={(e) =>
                        handlers.update(r.rule_id, {
                          post_type: e.target.value,
                        })
                      }
                    >
                      <option value="COMPANY_ADAPTED">COMPANY_ADAPTED</option>
                      <option value="SELF_CREATED">SELF_CREATED</option>
                    </select>
                  ) : (
                    r.post_type || "—"
                  )}
                </td>
                <td>
                  {editing && handlers ? (
                    <input
                      type="number"
                      min={0}
                      style={{ width: 64 }}
                      value={r.min_per_day}
                      onChange={(e) =>
                        handlers.update(r.rule_id, {
                          min_per_day: Number(e.target.value),
                        })
                      }
                    />
                  ) : (
                    r.min_per_day
                  )}
                </td>
                <td>
                  {editing && handlers ? (
                    <TimeScrollPicker
                      value={r.window_start}
                      aria-label={`Giờ bắt đầu ${r.rule_id}`}
                      onChange={(next) =>
                        handlers.update(r.rule_id, { window_start: next })
                      }
                    />
                  ) : (
                    r.window_start || "—"
                  )}
                </td>
                <td>
                  {editing && handlers ? (
                    <TimeScrollPicker
                      value={r.window_end}
                      allowEndOfDay
                      aria-label={`Giờ kết thúc ${r.rule_id}`}
                      onChange={(next) =>
                        handlers.update(r.rule_id, { window_end: next })
                      }
                    />
                  ) : (
                    r.window_end || "—"
                  )}
                </td>
                <td>
                  <div className="chips chips-platform chips-compact">
                    {ALL_PLATFORMS.map((p) => {
                      const on = platforms.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          className={`chip chip-icon ${on ? "on" : ""}`}
                          title={platformLabel(p)}
                          aria-label={platformLabel(p)}
                          aria-pressed={on}
                          disabled={!editing}
                          onClick={() =>
                            editing &&
                            handlers?.togglePlatform(r.rule_id, p)
                          }
                        >
                          <PlatformIcon platform={p} />
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td>
                  <button
                    type="button"
                    className={`chip chip-toggle ${aggOn ? "on" : ""}`}
                    disabled={!editing || !multi}
                    aria-pressed={aggOn}
                    title={
                      multi
                        ? "Bật: gộp chỉ tiêu. Tắt: mỗi nền một chỉ tiêu."
                        : "Chỉ 1 nền — luôn theo nền đó"
                    }
                    onClick={() =>
                      editing &&
                      multi &&
                      handlers?.update(r.rule_id, {
                        aggregate: !r.aggregate,
                      })
                    }
                  >
                    Cộng dồn
                  </button>
                </td>
                <td>
                  {editing && handlers ? (
                    <input
                      type="date"
                      value={r.effective_from || ""}
                      aria-label={`Hiệu lực từ ${r.rule_id}`}
                      onChange={(e) =>
                        handlers.update(r.rule_id, {
                          effective_from: e.target.value,
                        })
                      }
                    />
                  ) : (
                    r.effective_from || "—"
                  )}
                </td>
                {editing && handlers ? (
                  <td>
                    <button
                      type="button"
                      className="btn-ghost-danger"
                      title={`Xóa ${r.rule_id}`}
                      aria-label={`Xóa ${r.rule_id}`}
                      onClick={() => handlers.removeRule(r.rule_id)}
                    >
                      <TrashIcon />
                    </button>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
