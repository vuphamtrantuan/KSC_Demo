"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { warningLabels } from "@/lib/evidenceAssess";
import { ALL_PLATFORMS } from "@/lib/filters";

export type CompanyPostOption = {
  company_post_id: string;
  assigned_date: string;
  platform: string;
  topic: string;
  post_url: string;
  allow_like: boolean;
  allow_share: boolean;
  allow_comment: boolean;
  allow_adapt: boolean;
};

export type AccountOption = {
  account_id: string;
  platform: string;
};

export type SubmitFormDefaults = {
  metric?: string;
  postType?: string;
  platform?: string;
  /** Checklist working day YYYY-MM-DD — scores/pending land on this date. */
  localDate?: string;
};

/** Payload after a successful submit — used to append the expand list. */
export type SubmitResult = {
  submission_id: string;
  status: string;
  submitted_url: string;
  submitted_at?: string;
  metric: string;
  post_type_claim: string;
  platform: string;
  account_claim: string;
  company_post_id: string;
};

/**
 * Broker evidence intake — company post dropdown + image upload.
 * Inline: fields left, image drop zone right; large paste-friendly link input.
 */
export function SubmitForm({
  brokerId,
  companyPosts,
  accounts,
  defaults,
  variant = "page",
  onSubmitted,
}: {
  brokerId: string;
  companyPosts: CompanyPostOption[];
  accounts: AccountOption[];
  defaults?: SubmitFormDefaults;
  variant?: "page" | "inline";
  onSubmitted?: (result: SubmitResult) => void;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const initialMetric = defaults?.metric || "LIKE";
  const initialPostType = defaults?.postType || "";
  const initialPlatform =
    defaults?.platform && ALL_PLATFORMS.includes(defaults.platform)
      ? defaults.platform
      : "Facebook";

  const lockMetric = variant === "inline" && Boolean(defaults?.metric);
  const lockPostType =
    variant === "inline" &&
    Boolean(defaults?.postType) &&
    defaults?.postType !== "ALL";
  const lockPlatform = variant === "inline" && Boolean(defaults?.platform);

  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [metric, setMetric] = useState(initialMetric);
  const [postType, setPostType] = useState(initialPostType);
  const [platform, setPlatform] = useState(initialPlatform);
  const [companyPostId, setCompanyPostId] = useState("");
  const [submittedUrl, setSubmittedUrl] = useState("");
  const [accountId, setAccountId] = useState(
    () =>
      accounts.find((a) => a.platform === initialPlatform)?.account_id ?? "",
  );
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const needsCompanyPost =
    metric === "LIKE" ||
    metric === "SHARE" ||
    metric === "COMMENT" ||
    (metric === "POST" && postType === "COMPANY_ADAPTED");

  const accountOptions = useMemo(
    () => accounts.filter((a) => a.platform === platform),
    [accounts, platform],
  );

  const postOptions = useMemo(() => {
    return companyPosts.filter((p) => {
      if (p.platform !== platform) return false;
      if (metric === "LIKE") return p.allow_like;
      if (metric === "SHARE") return p.allow_share;
      if (metric === "COMMENT") return p.allow_comment;
      if (metric === "POST" && postType === "COMPANY_ADAPTED") {
        return p.allow_adapt;
      }
      return true;
    });
  }, [companyPosts, platform, metric, postType]);

  function onPlatformChange(next: string) {
    setPlatform(next);
    setCompanyPostId("");
    const acc = accounts.find((a) => a.platform === next);
    setAccountId(acc?.account_id ?? "");
  }

  function onFileChange(file: File | null) {
    if (!file) {
      setPreview(null);
      setFileName(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      alert("Chỉ nhận file ảnh (PNG/JPG/WebP/…)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Ảnh tối đa 5MB");
      return;
    }
    setFileName(file.name);
    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  function clearImage() {
    setPreview(null);
    setFileName(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setFormMsg(null);

    const url = submittedUrl.trim();
    if (!url) {
      setFormMsg({ kind: "err", text: "Nhập hoặc dán link minh chứng" });
      return;
    }
    if (
      metric === "POST" &&
      postType !== "COMPANY_ADAPTED" &&
      postType !== "SELF_CREATED"
    ) {
      setFormMsg({
        kind: "err",
        text: "POST phải chọn chế biến hoặc tự phát triển (không nộp ALL)",
      });
      return;
    }
    if (needsCompanyPost && !companyPostId) {
      setFormMsg({ kind: "err", text: "Chọn mã bài công ty cho chỉ tiêu này" });
      return;
    }
    if (!accountId) {
      setFormMsg({ kind: "err", text: "Chọn tài khoản công việc" });
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData(form);
      fd.set("broker_id", brokerId);
      fd.set("metric", metric);
      fd.set("post_type_claim", postType);
      fd.set("platform", platform);
      fd.set("account_claim", accountId);
      fd.set("company_post_id", companyPostId);
      fd.set("submitted_url", url);
      if (defaults?.localDate) fd.set("local_date", defaults.localDate);
      const fileInput = form.elements.namedItem("image") as HTMLInputElement;
      if (fileInput?.files?.[0]) {
        fd.set("image", fileInput.files[0]);
      }

      const res = await fetch("/api/evidence/submit", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        submission_id?: string;
        status?: string;
        submitted_at?: string;
        warnings?: string[];
        warning_messages?: string[];
        hard_blocks?: string[];
        can_verify?: boolean;
        duplicate_of?: string | null;
      } | null;
      if (!res.ok || !json?.ok || !json.submission_id) {
        setFormMsg({
          kind: "err",
          text: json?.error ?? `Nộp thất bại (HTTP ${res.status})`,
        });
        return;
      }

      const result: SubmitResult = {
        submission_id: json.submission_id,
        status: json.status || "PENDING",
        submitted_url: url,
        submitted_at: json.submitted_at,
        metric,
        post_type_claim: postType,
        platform,
        account_claim: accountId,
        company_post_id: companyPostId,
      };

      const labels =
        json.warning_messages && json.warning_messages.length
          ? json.warning_messages
          : warningLabels(json.warnings ?? []);
      const hardBlocks = json.hard_blocks ?? [];
      const blocked = hardBlocks.length > 0 || json.can_verify === false;
      const duplicateOf = json.duplicate_of?.trim() || "";
      if (blocked) {
        const reason =
          labels.length > 0
            ? labels.join("; ")
            : warningLabels(hardBlocks).join(", ");
        const origin = duplicateOf
          ? ` Hồ sơ gốc: ${duplicateOf}.`
          : "";
        setFormMsg({
          kind: "err",
          text: `Đã ghi nhận ${json.submission_id} nhưng không thể duyệt: ${reason}.${origin} Hồ sơ vẫn trong hàng đợi (Đang chờ duyệt).`,
        });
      } else {
        setFormMsg({
          kind: "ok",
          text: labels.length
            ? `Đã nộp ${json.submission_id} → PENDING. ${labels.join("; ")}.`
            : `Đã nộp ${json.submission_id} → PENDING (chờ kiểm tra).`,
        });
      }
      setCompanyPostId("");
      setSubmittedUrl("");
      clearImage();
      if (variant === "page") {
        setMetric(defaults?.metric || "LIKE");
        setPostType(defaults?.postType || "");
        const plat = defaults?.platform || "Facebook";
        setPlatform(plat);
        onPlatformChange(plat);
      } else {
        onPlatformChange(platform);
      }
      onSubmitted?.(result);
      router.refresh();
    } catch (err) {
      setFormMsg({
        kind: "err",
        text: err instanceof Error ? err.message : "Lỗi mạng khi nộp",
      });
    } finally {
      setBusy(false);
    }
  }

  const metaFields = (
    <>
      {variant === "page" || !lockMetric ? (
        <div className="f">
          Nhiệm vụ / chỉ tiêu
          <select
            name="metric"
            required
            value={metric}
            disabled={lockMetric}
            onChange={(e) => {
              setMetric(e.target.value);
              setCompanyPostId("");
              if (e.target.value !== "POST") setPostType("");
            }}
          >
            <option value="LIKE">LIKE</option>
            <option value="SHARE">SHARE</option>
            <option value="COMMENT">COMMENT</option>
            <option value="POST">POST</option>
          </select>
        </div>
      ) : null}

      {metric === "POST" && (variant === "page" || !lockPostType) ? (
        <div className="f">
          Loại bài đăng
          <select
            name="post_type_claim"
            required
            value={postType}
            disabled={lockPostType}
            onChange={(e) => {
              setPostType(e.target.value);
              setCompanyPostId("");
            }}
          >
            <option value="">— Chọn loại —</option>
            <option value="COMPANY_ADAPTED">Chế biến từ bài công ty</option>
            <option value="SELF_CREATED">Tự phát triển</option>
          </select>
        </div>
      ) : null}

      {!lockPlatform ? (
        <div className="f">
          Nền tảng
          <select
            name="platform"
            required
            value={platform}
            onChange={(e) => onPlatformChange(e.target.value)}
          >
            <option>Facebook</option>
            <option>TikTok</option>
            <option>YouTube</option>
            <option>Zalo</option>
          </select>
        </div>
      ) : (
        <input type="hidden" name="platform" value={platform} />
      )}

      <div className="f">
        Tài khoản công việc
        <select
          name="account_claim"
          required
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          <option value="">— Chọn tài khoản —</option>
          {accountOptions.map((a) => (
            <option key={a.account_id} value={a.account_id}>
              {a.account_id}
            </option>
          ))}
        </select>
        {accountOptions.length === 0 ? (
          <span className="sub">Không có TK công việc trên {platform}</span>
        ) : null}
      </div>

      <div className="f">
        Mã bài công ty{needsCompanyPost ? " *" : " (tuỳ chọn)"}
        <select
          name="company_post_id"
          required={needsCompanyPost}
          value={companyPostId}
          onChange={(e) => setCompanyPostId(e.target.value)}
        >
          <option value="">
            {postOptions.length
              ? "— Chọn bài công ty —"
              : "— Không có bài phù hợp —"}
          </option>
          {postOptions.map((p) => (
            <option key={p.company_post_id} value={p.company_post_id}>
              {p.company_post_id} · {p.topic} · {p.assigned_date}
            </option>
          ))}
        </select>
      </div>
    </>
  );

  const linkField = (
    <div className={`f submit-link-field ${variant === "inline" ? "lg" : ""}`}>
      Link minh chứng
      <input
        name="submitted_url"
        required
        type="text"
        inputMode="url"
        autoComplete="url"
        spellCheck={false}
        placeholder="Dán link minh chứng (Ctrl+V)…"
        value={submittedUrl}
        onChange={(e) => setSubmittedUrl(e.target.value)}
      />
    </div>
  );

  const messageBanner = formMsg ? (
    <div
      className={`submit-form-msg ${formMsg.kind === "ok" ? "ok" : "err"}`}
      role="status"
    >
      {formMsg.text}
    </div>
  ) : null;

  const imagePanel = (
    <div className={`submit-image-panel ${variant === "inline" ? "side" : ""}`}>
      <div className="submit-image-title">Ảnh chụp minh chứng</div>
      <label className="submit-image-drop">
        <input
          ref={fileRef}
          name="image"
          type="file"
          accept="image/*"
          onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
        />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Xem trước" className="submit-image-preview" />
        ) : (
          <span className="submit-image-hint">
            Kéo thả hoặc bấm để chọn ảnh
            <small>PNG/JPG/WebP · tối đa 5MB</small>
          </span>
        )}
      </label>
      {fileName ? (
        <div className="submit-image-meta">
          <span className="sub" title={fileName}>
            {fileName}
          </span>
          <button type="button" className="lk" onClick={clearImage}>
            Xóa ảnh
          </button>
        </div>
      ) : null}
    </div>
  );

  if (variant === "inline") {
    return (
      <form className="task-submit-form" onSubmit={onSubmit} noValidate>
        {messageBanner}
        <div className="task-submit-grid">
          <div className="task-submit-fields">
            {metaFields}
            {linkField}
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Đang nộp…" : "Gửi vào hàng đợi duyệt"}
            </button>
          </div>
          {imagePanel}
        </div>
      </form>
    );
  }

  return (
    <form
      className="card"
      onSubmit={onSubmit}
      noValidate
      style={{ maxWidth: 720 }}
    >
      {messageBanner}
      <div className="task-submit-fields page">
        {metaFields}
        {linkField}
      </div>
      {imagePanel}
      <button
        className="btn"
        type="submit"
        disabled={busy}
        style={{ marginTop: 16 }}
      >
        {busy ? "Đang nộp…" : "Gửi vào hàng đợi duyệt"}
      </button>
    </form>
  );
}
