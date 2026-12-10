"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  warningLabels,
  type AssessResult,
  type CompareField,
} from "@/lib/evidenceAssess";
import { mediaUrlForFile } from "@/lib/imagesRef";
import { queueStatusLabel } from "@/lib/queueFilters";
import { MetricIcon } from "./MetricIcon";
import { PlatformIcon, platformLabel } from "./PlatformIcon";

/** Post type: lit bulb = tự phát triển; unlit = chế biến từ bài công ty. */
function PostTypeIcon({ postType }: { postType: string }) {
  if (postType === "SELF_CREATED") {
    const title = "POST — Tự phát triển";
    return (
      <span className="queue-type-ico lit" title={title} aria-label={title}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <path
            fill="currentColor"
            d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"
          />
        </svg>
      </span>
    );
  }
  if (postType === "COMPANY_ADAPTED") {
    const title = "POST — Chế biến từ bài công ty";
    return (
      <span className="queue-type-ico dim" title={title} aria-label={title}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none">
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
            d="M9 21h6M10 17h4v-2.1A7 7 0 1 0 12 3a7 7 0 0 0-2 13.9V17z"
          />
        </svg>
      </span>
    );
  }
  return (
    <span className="queue-type-ico" title={postType} aria-label={postType}>
      {postType}
    </span>
  );
}

type Submission = {
  submission_id: string;
  broker_id: string;
  account_claim: string | null;
  platform: string;
  metric: string;
  post_type_claim: string | null;
  company_post_id: string | null;
  submitted_url: string | null;
  image_file: string | null;
  submitted_at: string;
  task_date?: string | null;
  status: string;
  warning_flags: string[] | null;
  review_note: string | null;
};

/** dd/mm/yyyy HH:mm (Vietnam). */
function formatSubmittedAt(iso: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(iso));
    const get = (t: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === t)?.value ?? "";
    return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
  } catch {
    return iso;
  }
}

/** Compare claimed vs observed, ignoring extension and `_crop`. */
function fieldsDiffer(field: CompareField, loose = false): boolean {
  const claimed = field.claimed?.trim() ?? "";
  const observed = field.observed?.trim() ?? "";
  if (!claimed || !observed) return false;
  if (!loose) return claimed !== observed;
  const norm = (value: string) =>
    value
      .replace(/\.(png|jpe?g|webp|gif)$/i, "")
      .replace(/_crop$/i, "")
      .toUpperCase();
  return norm(claimed) !== norm(observed);
}

function CompareLine({
  label,
  field,
  loose = false,
}: {
  label: string;
  field: CompareField;
  loose?: boolean;
}) {
  const differ = fieldsDiffer(field, loose);
  return (
    <div className={differ ? "bad" : undefined}>
      {label}: {field.claimed || "—"} / {field.observed || "—"}
    </div>
  );
}

/** dd/mm/yyyy for checklist task day. */
function formatTaskDate(
  taskDate: string | null | undefined,
  fallbackIso: string,
) {
  const day =
    taskDate && /^\d{4}-\d{2}-\d{2}$/.test(taskDate)
      ? taskDate
      : (() => {
          try {
            return new Intl.DateTimeFormat("en-CA", {
              timeZone: "Asia/Ho_Chi_Minh",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date(fallbackIso));
          } catch {
            return fallbackIso.slice(0, 10);
          }
        })();
  const [y, m, d] = day.split("-");
  return d && m && y ? `${d}/${m}/${y}` : day;
}

/**
 * Hàng đợi duyệt — chỉ hồ sơ nộp từ sheet `evidence_submissions`
 * (S01…). Tương tác / bài đăng sheet giữ ở Bản ghi với evidence_status.
 */
const PAGE = 40;

export function EvidenceReview({
  initial,
  assessments = {},
  actorRole = "manager",
  reviewedBy = "truong-phong",
}: {
  initial: Submission[];
  /** Live assessSubmission results keyed by submission_id. */
  assessments?: Record<string, AssessResult>;
  actorRole?: string;
  reviewedBy?: string;
}) {
  const router = useRouter();
  const listKey = initial
    .map((r) => `${r.submission_id}\t${r.status}\t${r.review_note ?? ""}`)
    .join("\n");
  const [rows, setRows] = useState(initial);
  const [listKeySeen, setListKeySeen] = useState(listKey);
  const [shown, setShown] = useState(PAGE);
  const [busyId, setBusyId] = useState<string | null>(null);
  if (listKeySeen !== listKey) {
    setListKeySeen(listKey);
    setRows(initial);
    setShown(PAGE);
  }

  // Newest first so a just-submitted duplicate is easy to find.
  const ordered = [...rows].sort(
    (a, b) =>
      b.submitted_at.localeCompare(a.submitted_at) ||
      b.submission_id.localeCompare(a.submission_id),
  );
  const visible = ordered.slice(0, shown);

  async function decide(id: string, status: string, note: string) {
    setBusyId(id);
    const res = await fetch("/api/evidence/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submission_id: id,
        status,
        review_note: note,
        actor_role: actorRole,
        reviewed_by: reviewedBy,
      }),
    });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) {
      alert(json.error ?? "Duyệt thất bại");
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.submission_id === id
          ? {
              ...r,
              status,
              review_note: note,
              warning_flags: json.warnings ?? r.warning_flags,
            }
          : r,
      ),
    );
    router.refresh();
  }

  return (
    <div>
      <p className="sub" style={{ marginBottom: 12 }}>
        <b>{ordered.length.toLocaleString("vi-VN")} hồ sơ</b>
        {actorRole === "manager" ? " · Người duyệt: Trưởng phòng" : null}
      </p>
      {ordered.length === 0 ? (
        <p className="sub">Không có hồ sơ khớp bộ lọc.</p>
      ) : (
        <ul className="queue-cards">
          {visible.map((r) => {
            const assessed = assessments[r.submission_id];
            const flags = assessed?.flags ?? r.warning_flags ?? [];
            const hard = new Set(assessed?.hardBlocks ?? []);
            const labels = assessed?.messages?.length
              ? assessed.messages
              : warningLabels(flags);
            const verifyBlocked = (assessed?.hardBlocks.length ?? 0) > 0;
            const imageSrc = r.image_file
              ? mediaUrlForFile(r.image_file) || `/evidence/${r.image_file}`
              : null;
            return (
              <li key={r.submission_id} className="queue-card">
                <div className="queue-card-top">
                  <div>
                    <div className="queue-card-id">{r.submission_id}</div>
                    <div className="queue-card-who">
                      {r.broker_id}
                      {r.account_claim ? ` · ${r.account_claim}` : ""}
                    </div>
                  </div>
                  <span
                    className={`queue-status status-${r.status.toLowerCase()}`}
                  >
                    {queueStatusLabel(r.status)}
                  </span>
                </div>

                <div className="queue-card-body">
                  {imageSrc ? (
                    <a href={imageSrc} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="queue-card-img"
                        src={imageSrc}
                        alt={r.image_file || "Minh chứng"}
                      />
                    </a>
                  ) : (
                    <div className="queue-card-img empty">Không ảnh</div>
                  )}
                  <div className="queue-card-main">
                    <div className="queue-metric-row">
                      <span
                        className="queue-platform-ico"
                        title={`Nền tảng: ${platformLabel(r.platform)}`}
                        aria-label={`Nền tảng: ${platformLabel(r.platform)}`}
                      >
                        <PlatformIcon platform={r.platform} size={16} />
                      </span>
                      {r.metric === "POST" && r.post_type_claim ? (
                        <PostTypeIcon postType={r.post_type_claim} />
                      ) : (
                        <MetricIcon metric={r.metric} />
                      )}
                      <span className="queue-metric-name">
                        {r.metric}
                        {r.post_type_claim
                          ? ` · ${
                              r.post_type_claim === "COMPANY_ADAPTED"
                                ? "Chế biến"
                                : r.post_type_claim === "SELF_CREATED"
                                  ? "Tự phát triển"
                                  : r.post_type_claim
                            }`
                          : ""}
                        {r.company_post_id ? ` · ${r.company_post_id}` : ""}
                      </span>
                    </div>
                    <div className="queue-card-meta">
                      Nộp {formatSubmittedAt(r.submitted_at)} · Nhiệm vụ{" "}
                      {formatTaskDate(r.task_date, r.submitted_at)}
                    </div>
                    {r.submitted_url ? (
                      <a
                        className="queue-card-url"
                        href={r.submitted_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {r.submitted_url}
                      </a>
                    ) : (
                      <span className="sub">Không có link</span>
                    )}
                    {labels.length > 0 ? (
                      <div className="queue-flags">
                        {flags.map((flag, index) => (
                          <span
                            key={flag}
                            className={
                              hard.has(flag) ? "queue-flag hard" : "queue-flag"
                            }
                            title={flag}
                          >
                            {labels[index] ?? warningLabels([flag])[0]}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="sub">Không có cảnh báo</span>
                    )}
                    {verifyBlocked ? (
                      <p className="queue-block-note" role="status">
                        Không thể duyệt:{" "}
                        {warningLabels(assessed?.hardBlocks ?? []).join(", ")}
                        {assessed?.duplicateOfId
                          ? ` · Hồ sơ gốc ${assessed.duplicateOfId}`
                          : ""}
                        . Dùng Từ chối hoặc Yêu cầu bổ sung.
                      </p>
                    ) : null}
                    {assessed ? (
                      <div className="queue-compare">
                        <CompareLine
                          label="TK"
                          field={assessed.comparison.account}
                        />
                        <CompareLine
                          label="Loại"
                          field={assessed.comparison.postType}
                        />
                        <CompareLine
                          label="ID"
                          field={assessed.comparison.canonical}
                        />
                        <CompareLine
                          label="Ảnh"
                          field={assessed.comparison.image}
                          loose
                        />
                      </div>
                    ) : null}
                  </div>
                </div>

                {r.status === "PENDING" ? (
                  <div className="queue-card-actions">
                    <button
                      type="button"
                      className="btn"
                      disabled={busyId === r.submission_id || verifyBlocked}
                      title={
                        verifyBlocked
                          ? `Không duyệt được: ${warningLabels(assessed?.hardBlocks ?? []).join(", ")}`
                          : undefined
                      }
                      onClick={() =>
                        decide(r.submission_id, "VERIFIED", "Đủ căn cứ")
                      }
                    >
                      Duyệt
                    </button>
                    <button
                      type="button"
                      className="btn o"
                      disabled={busyId === r.submission_id}
                      onClick={() =>
                        decide(
                          r.submission_id,
                          "REJECTED",
                          "Không hợp lệ / mâu thuẫn",
                        )
                      }
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      className="btn o"
                      disabled={busyId === r.submission_id}
                      onClick={() =>
                        decide(
                          r.submission_id,
                          "UNAVAILABLE",
                          "Yêu cầu bổ sung / thiếu quyền quan sát",
                        )
                      }
                    >
                      Yêu cầu bổ sung
                    </button>
                  </div>
                ) : r.review_note ? (
                  <p className="sub queue-card-note">{r.review_note}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {shown < ordered.length ? (
        <button
          type="button"
          className="btn o"
          onClick={() => setShown((count) => count + PAGE)}
        >
          Xem thêm{" "}
          {Math.min(PAGE, ordered.length - shown).toLocaleString("vi-VN")} hồ sơ
        </button>
      ) : null}
    </div>
  );
}
