"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  evidenceMatchesTask,
  type DailyTask,
  type DailyTaskStatus,
  type TaskEvidenceItem,
} from "@/lib/dailyTasks";
import { withFilters } from "@/lib/filters";
import { isLocalEvidenceImage } from "@/lib/imagesRef";
import { PlatformIcon } from "./PlatformIcon";
import { useSoftNavigate } from "./PendingNavigation";
import {
  SubmitForm,
  type AccountOption,
  type CompanyPostOption,
  type SubmitResult,
} from "./SubmitForm";

function badge(status: DailyTaskStatus) {
  if (status === "verified") return "✓";
  if (status === "pending") return "?";
  if (status === "rejected") return "✕";
  if (status === "unavailable") return "–";
  if (status === "late") return "!";
  return "○";
}

function expandButtonLabel(
  status: DailyTaskStatus,
  expanded: boolean,
  canSubmit: boolean,
): string {
  if (expanded) return "Thu gọn";
  if (!canSubmit) return "Chi tiết ›";
  if (status === "verified" || status === "pending") return "Nộp thêm ›";
  if (status === "rejected" || status === "unavailable") return "Nộp lại ›";
  if (status === "late") return "Nộp đúng giờ ›";
  return "Nộp ›";
}

/** True when URL is a local upload / images_ref or looks like an image file. */
function isEvidenceImage(url: string): boolean {
  return isLocalEvidenceImage(url);
}

/** dd/mm HH:mm (Vietnam). */
function formatWhen(iso: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(iso));
    const get = (t: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === t)?.value ?? "";
    return `${get("day")}/${get("month")} ${get("hour")}:${get("minute")}`;
  } catch {
    return iso;
  }
}

function statusTone(status: string) {
  const s = status.toUpperCase();
  if (s === "VERIFIED") return "ok";
  if (s === "PENDING") return "pend";
  if (s === "REJECTED") return "miss";
  return "muted";
}

/**
 * Broker checklist — target is minimum; expand shows submitted list + form.
 */
export function DailyTaskList({
  date,
  tasks,
  evidence = [],
  showSubmit,
  brokerId,
  companyPosts = [],
  accounts = [],
}: {
  date: string;
  tasks: DailyTask[];
  evidence?: TaskEvidenceItem[];
  showSubmit: boolean;
  brokerId?: string;
  companyPosts?: CompanyPostOption[];
  accounts?: AccountOption[];
}) {
  const searchParams = useSearchParams();
  const { navigate } = useSoftNavigate();
  const [rows, setRows] = useState(tasks);
  const [items, setItems] = useState(evidence);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  /** Open Bản ghi chứng cứ focused on this activity id. */
  function openRecord(e: TaskEvidenceItem) {
    if (!brokerId) return;
    const href = withFilters("/records", searchParams, {
      broker: brokerId,
      dateFrom: date,
      dateTo: date,
      focus: e.id,
    });
    navigate(href);
  }

  useEffect(() => {
    setRows(tasks);
  }, [tasks]);

  useEffect(() => {
    setItems(evidence);
  }, [evidence]);

  const open = rows.filter((t) => t.status !== "verified").length;

  function toggle(taskId: string) {
    setExpandedId((cur) => (cur === taskId ? null : taskId));
  }

  function markPending(taskId: string, result?: SubmitResult) {
    const task = rows.find((t) => t.id === taskId);
    if (result && task) {
      const sid = result.submission_id;
      const id =
        sid.startsWith("EV-") || sid.startsWith("PV-")
          ? sid
          : result.metric === "POST"
            ? `PV-${sid}`
            : `EV-${sid}`;
      const optimistic: TaskEvidenceItem = {
        id,
        metric: result.metric,
        postType: result.post_type_claim || "",
        platform: result.platform,
        status: result.status || "PENDING",
        accountId: result.account_claim,
        url: result.submitted_url,
        occurredAt: result.submitted_at || new Date().toISOString(),
        companyPostId: result.company_post_id || null,
        source: "SELF_REPORT",
      };
      setItems((prev) => {
        if (prev.some((p) => p.id === optimistic.id)) return prev;
        return [optimistic, ...prev];
      });
    }

    setRows((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const pending = t.pending + 1;
        if (t.done >= t.target && t.target > 0) {
          return {
            ...t,
            pending,
            status: "verified",
            statusLabel: `VERIFIED (đủ căn cứ) · +${pending} chờ duyệt`,
          };
        }
        return {
          ...t,
          pending,
          status: "pending",
          statusLabel: "PENDING (chờ kiểm tra)",
        };
      }),
    );
    // Keep expand open so the new submission appears in the list.
    setExpandedId(taskId);
  }

  return (
    <div className="card">
      <div className="hd">
        <h2>Công việc ngày {date}</h2>
        <small>
          {open === 0
            ? "Đủ chỉ tiêu ngày · có thể nộp thêm"
            : (() => {
                const late = rows.filter((t) => t.status === "late").length;
                const short = rows.filter((t) => t.status === "short").length;
                const parts = [`${open}/${rows.length} việc chưa xong`];
                if (late > 0) parts.push(`${late} sai giờ`);
                if (short > 0) parts.push(`${short} thiếu`);
                return parts.join(" · ");
              })()}
        </small>
      </div>
      {rows.length === 0 ? (
        <p className="sub">Không có chỉ tiêu hiệu lực.</p>
      ) : (
        <ul className="task-list">
          {rows.map((t) => {
            const canSubmit = showSubmit && Boolean(brokerId);
            const expanded = expandedId === t.id;
            const over = t.done > t.target && t.target > 0;
            const taskItems = items.filter((e) => evidenceMatchesTask(e, t));
            return (
              <li
                key={t.id}
                className={`task-item status-${t.status}${expanded ? " is-open" : ""}`}
              >
                <div
                  className="task-row is-clickable"
                  role="button"
                  tabIndex={0}
                  aria-expanded={expanded}
                  onClick={() => toggle(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(t.id);
                    }
                  }}
                >
                  <div className="task-main">
                    <span className="task-badge" aria-hidden>
                      {badge(t.status)}
                    </span>
                    <div>
                      <div className="task-label">{t.label}</div>
                      <div className="task-meta">
                        <span className={over ? "task-progress-over" : undefined}>
                          {t.done}/{t.target}
                        </span>
                        {over ? " · vượt chỉ tiêu" : ""}
                        {t.status === "late" && t.verified > t.done
                          ? ` · XM ${t.verified}`
                          : ""}
                        {t.windowHint ? ` · ${t.windowHint}` : ""}
                        {" · "}
                        <span className={`task-status-text status-${t.status}`}>
                          {t.statusLabel}
                        </span>
                        {taskItems.length > 0 ? (
                          <span className="task-meta-count">
                            {" · "}
                            {taskItems.length} bản ghi
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`lk task-nop-btn ${expanded ? "on" : ""}`}
                    aria-expanded={expanded}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(t.id);
                    }}
                  >
                    {expandButtonLabel(t.status, expanded, canSubmit)}
                  </button>
                </div>

                {expanded ? (
                  <div className="task-expand">
                    <div className="task-evidence">
                      <div className="task-evidence-hd">
                        <strong>Đã nộp / ghi nhận</strong>
                        <small>
                          {taskItems.length === 0
                            ? "Chưa có bản ghi"
                            : `${taskItems.length} mục · ngày ${date}`}
                        </small>
                      </div>
                      {taskItems.length === 0 ? (
                        <p className="sub" style={{ margin: 0 }}>
                          Chưa có minh chứng cho chỉ tiêu này.
                        </p>
                      ) : (
                        <ul className="task-evidence-list">
                          {taskItems.map((e) => {
                            const tone = statusTone(e.status);
                            const canOpen = Boolean(brokerId);
                            return (
                              <li
                                key={e.id}
                                className={`task-evidence-item${canOpen ? " is-clickable" : ""}`}
                                role={canOpen ? "link" : undefined}
                                tabIndex={canOpen ? 0 : undefined}
                                title={
                                  canOpen
                                    ? "Xem bản ghi chứng cứ tương ứng"
                                    : undefined
                                }
                                onClick={() => {
                                  if (canOpen) openRecord(e);
                                }}
                                onKeyDown={(ev) => {
                                  if (!canOpen) return;
                                  if (ev.key === "Enter" || ev.key === " ") {
                                    ev.preventDefault();
                                    openRecord(e);
                                  }
                                }}
                              >
                                <div className="task-evidence-main">
                                  {e.url && isEvidenceImage(e.url) ? (
                                    <a
                                      className="task-evidence-thumb-link"
                                      href={e.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(ev) => ev.stopPropagation()}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        className="task-evidence-thumb"
                                        src={e.url}
                                        alt="Minh chứng"
                                      />
                                    </a>
                                  ) : (
                                    <PlatformIcon
                                      platform={e.platform}
                                      size={14}
                                    />
                                  )}
                                  <div className="task-evidence-body">
                                    <div className="task-evidence-line">
                                      <span
                                        className={`task-evidence-status tone-${tone}`}
                                      >
                                        {e.status || "—"}
                                      </span>
                                      <span className="task-evidence-acct">
                                        {e.accountId || "—"}
                                      </span>
                                      {e.companyPostId ? (
                                        <span className="task-evidence-cp">
                                          {e.companyPostId}
                                        </span>
                                      ) : null}
                                      <span className="task-evidence-when">
                                        {formatWhen(e.occurredAt)}
                                      </span>
                                      {canOpen ? (
                                        <span className="task-evidence-goto">
                                          Bản ghi ›
                                        </span>
                                      ) : null}
                                    </div>
                                    {e.url ? (
                                      <a
                                        className="task-evidence-url"
                                        href={e.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(ev) => ev.stopPropagation()}
                                      >
                                        {e.url}
                                      </a>
                                    ) : (
                                      <span className="sub">Không có link</span>
                                    )}
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {canSubmit ? (
                      <div className="task-submit-block">
                        <p className="sub" style={{ margin: "0 0 10px" }}>
                          Nộp minh chứng cho <strong>{t.label}</strong>
                          {t.platform ? ` · ${t.platform}` : ""} — ngày{" "}
                          <strong>{date}</strong>
                          {t.status === "verified"
                            ? " (đã đạt chỉ tiêu, nộp thêm vẫn được)."
                            : " → PENDING (chờ kiểm tra)."}
                        </p>
                        <SubmitForm
                          brokerId={brokerId!}
                          companyPosts={companyPosts}
                          accounts={accounts}
                          variant="inline"
                          defaults={{
                            metric: t.metric,
                            postType:
                              t.postType && t.postType !== "ALL"
                                ? t.postType
                                : undefined,
                            platform: t.platform || undefined,
                            localDate: date,
                          }}
                          onSubmitted={(result) => markPending(t.id, result)}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
