/**
 * Pure evidence assessment for submit, review, and fixture seed.
 * Compares a claim to url_lookup + verification tables + sibling submissions.
 * Image checks use stored filenames and SHA-256 hashes (no OCR, no live fetch).
 * example.invalid is the demo mock host: a lookup hit is an accessible post
 * only when that object agrees with the claimed company source. Any other
 * example.invalid URL is not a Facebook/TikTok/YouTube/Zalo post link.
 */
import { isInWindow, toLocalDate } from "./timeWindow";
import {
  fallbackCanonicalId,
  normalizeUrl,
  platformFromHost,
} from "./urlNormalize";

export type EvidenceSubmissionInput = {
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
  status?: string | null;
};

export type UrlLookupRow = {
  lookup_url: string;
  platform: string;
  canonical_object_id: string;
  object_type?: string | null;
  access_status: string;
};

export type VerificationPostRow = {
  canonical_post_id: string;
  owner_account_id: string;
  platform?: string | null;
  published_at: string;
  post_type: string;
  company_post_id?: string | null;
  visibility?: string | null;
};

export type VerificationActionRow = {
  action_id: string;
  account_id: string;
  platform?: string | null;
  company_post_id?: string | null;
  action: string;
  observed_at?: string | null;
};

export type CompanyPostRef = {
  company_post_id: string;
  platform?: string | null;
  approval?: string | null;
  /** Registered company URL (`post_url` or verification `source_url`). */
  post_url?: string | null;
};

export type ExistingPostRef = {
  post_id?: string | null;
  canonical_post_id: string | null;
  platform?: string | null;
  evidence_status?: string | null;
};

export type WindowRule = {
  metric: string;
  post_type?: string | null;
  window_start?: string | null;
  window_end?: string | null;
  effective_from?: string | null;
};

export type AssessContext = {
  urlLookup: UrlLookupRow[];
  verificationPosts: VerificationPostRow[];
  verificationActions?: VerificationActionRow[];
  /** Full queue, including the row being assessed. */
  submissions: EvidenceSubmissionInput[];
  /** Promoted posts already in the activity log (VERIFIED counts as taken). */
  existingPosts?: ExistingPostRef[];
  companyPosts?: CompanyPostRef[];
  rules?: WindowRule[];
  /**
   * SHA-256 of image bytes keyed by filename.
   * Live uploads are renamed, so reuse cannot be detected from the name alone.
   */
  imageHashes?: Record<string, string>;
};

export type CompareField = {
  claimed: string | null;
  observed: string | null;
};

export type EvidenceComparison = {
  account: CompareField;
  postType: CompareField;
  canonical: CompareField;
  image: CompareField;
};

export type AssessResult = {
  canonicalObjectId: string | null;
  flags: string[];
  /** One concrete sentence per flag. Empty when there is no warning. */
  messages: string[];
  hardBlocks: string[];
  /** Prior submission that occupies the same LIKE/SHARE/COMMENT slot, if any. */
  duplicateOfId: string | null;
  inWindow: boolean;
  comparison: EvidenceComparison;
};

/** Vietnamese queue labels. Unknown codes fall back to the code itself. */
export const WARNING_LABELS: Record<string, string> = {
  AUTHOR_MISMATCH: "Sai chủ tài khoản",
  DUPLICATE_CANONICAL_POST: "Trùng ID bài",
  NEAR_DUPLICATE_IMAGE_SUSPECTED: "Ảnh cắt / gần giống",
  IMAGE_CANONICAL_MISMATCH: "Ảnh khác link",
  IMAGE_REUSED: "Ảnh dùng lại",
  ACCESS_RESTRICTED: "Link hạn chế",
  ACCESS_DELETED: "Bài đã xóa",
  OUT_OF_WINDOW: "Ngoài giờ",
  MISSING_IMAGE: "Thiếu ảnh",
  MISSING_URL: "Thiếu link",
  INVALID_URL: "URL không hợp lệ",
  URL_NOT_IN_LOOKUP: "URL không có trong bảng đối chiếu",
  COMPANY_SOURCE_MISMATCH: "Link lệch bài nguồn",
  DUPLICATE_ACTION: "Trùng báo cáo",
  POST_TYPE_MISMATCH: "Loại bài lệch nguồn",
  PUBLISHED_DAY_MISMATCH: "Ngày đăng lệch quan sát",
  PLATFORM_MISMATCH: "Lệch nền tảng",
  UNKNOWN_COMPANY_POST: "Không rõ bài công ty",
  COMPANY_POST_NOT_APPROVED: "Bài công ty chưa duyệt",
  COMPANY_POST_PLATFORM_MISMATCH: "Bài công ty lệch nền tảng",
};

/**
 * Flags that block VERIFIED. Out-of-window and post-type / publish-day notes
 * stay warnings so a reviewer can still verify a timing issue.
 * A reused or cropped image does not hard-block POST (weak screenshot), but
 * it does hard-block LIKE/SHARE/COMMENT — a shared image cannot confirm the
 * action. DUPLICATE_CANONICAL_POST is the non-primary claim of a post id.
 * DUPLICATE_ACTION is a repeated LIKE/SHARE/COMMENT for the same person.
 */
const HARD_FLAGS = new Set([
  "AUTHOR_MISMATCH",
  "DUPLICATE_CANONICAL_POST",
  "DUPLICATE_ACTION",
  "INVALID_URL",
  "MISSING_URL",
  "MISSING_IMAGE",
  "ACCESS_RESTRICTED",
  "ACCESS_DELETED",
  "IMAGE_CANONICAL_MISMATCH",
  "COMPANY_SOURCE_MISMATCH",
]);

const FLAG_ORDER = [
  "INVALID_URL",
  "MISSING_URL",
  "URL_NOT_IN_LOOKUP",
  "ACCESS_RESTRICTED",
  "ACCESS_DELETED",
  "PLATFORM_MISMATCH",
  "COMPANY_SOURCE_MISMATCH",
  "AUTHOR_MISMATCH",
  "DUPLICATE_CANONICAL_POST",
  "DUPLICATE_ACTION",
  "IMAGE_CANONICAL_MISMATCH",
  "IMAGE_REUSED",
  "NEAR_DUPLICATE_IMAGE_SUSPECTED",
  "MISSING_IMAGE",
  "OUT_OF_WINDOW",
  "POST_TYPE_MISMATCH",
  "PUBLISHED_DAY_MISMATCH",
  "UNKNOWN_COMPANY_POST",
  "COMPANY_POST_NOT_APPROVED",
  "COMPANY_POST_PLATFORM_MISMATCH",
];

/** Windows used when the caller does not pass rules (matches seed Quy_dinh). */
const DEFAULT_WINDOWS: WindowRule[] = [
  { metric: "LIKE", post_type: "", window_start: "00:00", window_end: "24:00" },
  { metric: "SHARE", post_type: "", window_start: "00:00", window_end: "24:00" },
  {
    metric: "COMMENT",
    post_type: "",
    window_start: "00:00",
    window_end: "24:00",
  },
  {
    metric: "POST",
    post_type: "COMPANY_ADAPTED",
    window_start: "08:00",
    window_end: "10:00",
  },
  {
    metric: "POST",
    post_type: "SELF_CREATED",
    window_start: "19:00",
    window_end: "21:00",
  },
];

/**
 * Label for one warning code.
 */
export function warningLabel(flag: string): string {
  return WARNING_LABELS[flag] ?? flag;
}

/**
 * Labels in flag order. The same display text is not repeated.
 */
export function warningLabels(flags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const flag of flags) {
    const label = warningLabel(flag);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

function blank(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text ? text : null;
}

function fileBase(name: string | null | undefined): string {
  const text = blank(name);
  if (!text) return "";
  return text.split(/[/\\]/).pop() ?? "";
}

function imageStem(name: string | null | undefined): string {
  return fileBase(name).replace(/\.(png|jpe?g|webp|gif)$/i, "");
}

/** Stem used to compare an image with a canonical id (`POST_A_crop` → `POST_A`). */
function imageCanonicalStem(name: string | null | undefined): string {
  return imageStem(name).replace(/_crop$/i, "");
}

function isCropFile(name: string | null | undefined): boolean {
  const base = fileBase(name);
  if (!base) return false;
  return /_crop\.(png|jpe?g|webp|gif)$/i.test(base) || /crop/i.test(base);
}

/** Demo screenshots are named POST_* / ACT_*. Timestamp uploads are not. */
function localHm(iso: string): string {
  const minutes = (() => {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date(iso));
      const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
      const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
      return hour * 60 + minute;
    } catch {
      return null;
    }
  })();
  if (minutes === null) return "";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function isNamedEvidenceFile(name: string | null | undefined): boolean {
  return /^(POST|ACT)_[A-Z0-9_]+$/i.test(imageCanonicalStem(name));
}

function imageHashOf(
  name: string | null | undefined,
  hashes: Record<string, string> | undefined,
): string | null {
  const base = fileBase(name);
  if (!base || !hashes) return null;
  return hashes[base] || hashes[base.toLowerCase()] || null;
}

function earlierThan(
  a: EvidenceSubmissionInput,
  b: EvidenceSubmissionInput,
): boolean {
  if (a.submitted_at !== b.submitted_at) return a.submitted_at < b.submitted_at;
  return a.submission_id < b.submission_id;
}

/**
 * Lookup candidates: raw, tracking-stripped, and the same without a hash.
 */
function lookupCandidates(raw: string): string[] {
  const trimmed = raw.trim();
  const out = new Set<string>([trimmed]);
  try {
    const normalized = normalizeUrl(trimmed);
    out.add(normalized);
    const noHash = new URL(trimmed);
    noHash.hash = "";
    const bare = noHash.toString();
    out.add(bare);
    out.add(normalizeUrl(bare));
  } catch {
    // Malformed URLs are handled by the caller.
  }
  return [...out];
}

export type UrlResolution = {
  valid: boolean;
  missing: boolean;
  normalized: string | null;
  hit: UrlLookupRow | null;
};

/**
 * Resolve a submitted URL against the in-memory lookup table.
 * Malformed strings are invalid. Well-formed misses stay valid with hit=null.
 */
export function resolveUrl(
  raw: string | null | undefined,
  lookup: UrlLookupRow[],
): UrlResolution {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return { valid: false, missing: true, normalized: null, hit: null };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, missing: false, normalized: null, hit: null };
  }
  if (!parsed.hostname) {
    return { valid: false, missing: false, normalized: null, hit: null };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { valid: false, missing: false, normalized: null, hit: null };
  }
  const normalized = normalizeUrl(trimmed);
  const candidates = new Set(lookupCandidates(trimmed));
  const hit = lookup.find((row) => candidates.has(row.lookup_url)) ?? null;
  return { valid: true, missing: false, normalized, hit };
}

/**
 * Canonical object id for a URL, or null when the URL is missing/invalid.
 * Unknown but well-formed URLs fall back to the last path segment.
 */
export function resolveCanonicalId(
  raw: string | null | undefined,
  lookup: UrlLookupRow[],
): string | null {
  const resolved = resolveUrl(raw, lookup);
  if (!resolved.valid) return null;
  if (resolved.hit?.canonical_object_id) return resolved.hit.canonical_object_id;
  return fallbackCanonicalId(raw!.trim());
}

const ACTION_METRICS = new Set(["LIKE", "SHARE", "COMMENT"]);

/**
 * Normalized http(s) URL, or null when the string is not a usable link.
 */
function normalizedHttpUrl(raw: string | null | undefined): string | null {
  const text = blank(raw);
  if (!text) return null;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return normalizeUrl(text);
  } catch {
    return null;
  }
}

/**
 * Company-post id the URL itself points at.
 * Personal post URLs (lookup object_type POST) do not count — those are the
 * broker's own post, not the company source link.
 */
function companyIdFromLink(
  raw: string | null | undefined,
  hit: UrlLookupRow | null,
  companyPosts: CompanyPostRef[] | undefined,
): string | null {
  if (hit) {
    const type = (hit.object_type ?? "").trim().toUpperCase();
    const id = blank(hit.canonical_object_id);
    if (type === "COMPANY" && id) return id;
    if (type !== "POST" && id && companyPosts?.some((row) => row.company_post_id === id)) {
      return id;
    }
  }
  const normalized = normalizedHttpUrl(raw);
  if (normalized && companyPosts) {
    const byUrl = companyPosts.find((row) => {
      const posted = blank(row.post_url);
      return Boolean(posted && normalizedHttpUrl(posted) === normalized);
    });
    if (byUrl) return byUrl.company_post_id;
  }
  if (!raw) return null;
  try {
    const parts = new URL(raw.trim()).pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() !== "company" || !parts[1]) return null;
    const id = decodeURIComponent(parts[1]);
    if (!companyPosts || companyPosts.some((row) => row.company_post_id === id)) {
      return id;
    }
  } catch {
    return null;
  }
  return null;
}

type HostDecision = {
  invalid: boolean;
  /** Real platform host that is well-formed but absent from the lookup table. */
  softMiss: boolean;
  host: string | null;
  platform: string | null;
};

/**
 * Host policy. Real platform hosts are a valid shape. example.invalid and any
 * other non-platform host are accessible only when lookup authorizes the URL
 * and that object matches the claimed company source. No live HTTP fetch.
 */
function decideHost(
  raw: string,
  hit: UrlLookupRow | null,
  companyConflict: boolean,
): HostDecision {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { invalid: true, softMiss: false, host: null, platform: null };
  }
  const host = parsed.hostname.toLowerCase();
  const platform = platformFromHost(host);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { invalid: true, softMiss: false, host, platform };
  }
  if (platform) {
    return { invalid: false, softMiss: !hit, host, platform };
  }
  if (hit && !companyConflict) {
    return { invalid: false, softMiss: false, host, platform };
  }
  return { invalid: true, softMiss: false, host, platform };
}

function localDay(iso: string): string | null {
  try {
    return toLocalDate(iso);
  } catch {
    return null;
  }
}

/** PENDING and VERIFIED occupy the action slot. Rejected rows do not. */
function holdsActionSlot(status: string | null | undefined): boolean {
  const value = (status ?? "PENDING").toUpperCase();
  return value !== "REJECTED" && value !== "UNAVAILABLE";
}

/**
 * LIKE/SHARE/COMMENT identity: same broker, action, and Vietnam-local day,
 * plus the same claimed company post or the same normalized URL (so a
 * changed company-post id cannot open a second count).
 */
function sameActionReport(
  a: EvidenceSubmissionInput,
  b: EvidenceSubmissionInput,
  lookup: UrlLookupRow[],
  companyPosts: CompanyPostRef[] | undefined,
): boolean {
  if (a.broker_id !== b.broker_id) return false;
  if (a.metric !== b.metric || !ACTION_METRICS.has(a.metric)) return false;
  const dayA = localDay(a.submitted_at);
  const dayB = localDay(b.submitted_at);
  if (!dayA || dayA !== dayB) return false;
  const claimA = blank(a.company_post_id);
  const claimB = blank(b.company_post_id);
  if (claimA && claimB && claimA === claimB) return true;
  const urlA = normalizedHttpUrl(a.submitted_url);
  const urlB = normalizedHttpUrl(b.submitted_url);
  if (urlA && urlB && urlA === urlB) return true;
  const resolvedA = companyIdFromLink(
    a.submitted_url,
    resolveUrl(a.submitted_url, lookup).hit,
    companyPosts,
  );
  const resolvedB = companyIdFromLink(
    b.submitted_url,
    resolveUrl(b.submitted_url, lookup).hit,
    companyPosts,
  );
  if (resolvedA && (resolvedA === claimB || resolvedA === resolvedB)) return true;
  if (resolvedB && resolvedB === claimA) return true;
  return false;
}

function isHardFlag(flag: string, metric: string): boolean {
  if (HARD_FLAGS.has(flag)) return true;
  if (
    metric !== "POST" &&
    (flag === "IMAGE_REUSED" || flag === "NEAR_DUPLICATE_IMAGE_SUSPECTED")
  ) {
    return true;
  }
  return false;
}

function windowFor(
  rules: WindowRule[] | undefined,
  metric: string,
  postType: string | null,
  asOf: string | null,
): { start: string | null; end: string | null } | null {
  const source = rules && rules.length > 0 ? rules : DEFAULT_WINDOWS;
  const matches = source
    .filter((rule) => {
      if (rule.metric !== metric) return false;
      const pt = rule.post_type ?? "";
      if (metric === "POST") {
        if (pt !== (postType ?? "")) return false;
      } else if (pt) {
        return false;
      }
      if (asOf && rule.effective_from && rule.effective_from > asOf) return false;
      return true;
    })
    .sort((a, b) =>
      String(b.effective_from || "").localeCompare(String(a.effective_from || "")),
    );
  const rule = matches[0];
  if (!rule) return null;
  return {
    start: rule.window_start ?? null,
    end: rule.window_end ?? null,
  };
}

/**
 * Half-open window for an activity timestamp. POST uses the claimed type.
 * Missing rules fall back to the seeded 08:00–10:00 / 19:00–21:00 windows.
 */
export function activityInWindow(input: {
  metric: string;
  postType: string | null;
  occurredAt: string;
  rules?: WindowRule[];
}): boolean {
  const asOf = (() => {
    try {
      return toLocalDate(input.occurredAt);
    } catch {
      return null;
    }
  })();
  const window = windowFor(input.rules, input.metric, input.postType, asOf);
  if (!window) return true;
  return isInWindow(input.occurredAt, window.start, window.end);
}

function accessFlag(status: string | null | undefined): string | null {
  if (!status || status === "PUBLIC") return null;
  if (status === "RESTRICTED") return "ACCESS_RESTRICTED";
  if (status === "DELETED") return "ACCESS_DELETED";
  return `ACCESS_${status}`;
}

function orderFlags(flags: Iterable<string>): string[] {
  const set = new Set(flags);
  const ordered = FLAG_ORDER.filter((flag) => set.has(flag));
  for (const flag of set) {
    if (!ordered.includes(flag)) ordered.push(flag);
  }
  return ordered;
}

/**
 * Normalize a fixture or database row into the assessor input.
 * Does not rewrite submitted_at.
 */
export function submissionFromRecord(row: {
  submission_id: unknown;
  broker_id: unknown;
  account_claim?: unknown;
  platform: unknown;
  metric: unknown;
  post_type_claim?: unknown;
  company_post_id?: unknown;
  submitted_url?: unknown;
  image_file?: unknown;
  submitted_at: unknown;
  task_date?: unknown;
  status?: unknown;
}): EvidenceSubmissionInput {
  const text = (value: unknown) => {
    const trimmed = value == null ? "" : String(value).trim();
    return trimmed ? trimmed : null;
  };
  const task = text(row.task_date);
  return {
    submission_id: String(row.submission_id ?? ""),
    broker_id: String(row.broker_id ?? ""),
    account_claim: text(row.account_claim),
    platform: String(row.platform ?? ""),
    metric: String(row.metric ?? ""),
    post_type_claim: text(row.post_type_claim),
    company_post_id: text(row.company_post_id),
    submitted_url: text(row.submitted_url),
    image_file: text(row.image_file),
    submitted_at: String(row.submitted_at ?? ""),
    task_date: task && /^\d{4}-\d{2}-\d{2}$/.test(task) ? task : null,
    status: text(row.status),
  };
}

/**
 * Assess one submission against lookup tables and sibling claims.
 * Does not read the database; pass those rows in `context`.
 */
export function assessSubmission(
  submission: EvidenceSubmissionInput,
  context: AssessContext,
): AssessResult {
  const flags = new Set<string>();
  const metric = submission.metric;
  const isPost = metric === "POST";
  const imageName = fileBase(submission.image_file);
  const url = resolveUrl(submission.submitted_url, context.urlLookup);

  let canonical: string | null = null;
  let resolvedCompanyId: string | null = null;
  let invalidHost: string | null = null;
  let hostPlatform: string | null = null;
  const claimedCompanyId = blank(submission.company_post_id);

  if (url.missing) {
    flags.add("MISSING_URL");
  } else if (!url.valid) {
    flags.add("INVALID_URL");
  } else {
    const submitted = submission.submitted_url!.trim();
    if (url.hit) {
      canonical = url.hit.canonical_object_id || null;
      const fromLookup = accessFlag(url.hit.access_status);
      if (fromLookup) flags.add(fromLookup);
      if (url.hit.platform && url.hit.platform !== submission.platform) {
        flags.add("PLATFORM_MISMATCH");
      }
    } else {
      canonical = fallbackCanonicalId(submitted);
    }
    resolvedCompanyId = companyIdFromLink(
      submitted,
      url.hit,
      context.companyPosts,
    );
    const companyConflict = Boolean(
      claimedCompanyId &&
        resolvedCompanyId &&
        claimedCompanyId !== resolvedCompanyId,
    );
    if (companyConflict) flags.add("COMPANY_SOURCE_MISMATCH");
    const host = decideHost(submitted, url.hit, companyConflict);
    invalidHost = host.host;
    hostPlatform = host.platform;
    if (host.invalid) flags.add("INVALID_URL");
    else if (host.softMiss) flags.add("URL_NOT_IN_LOOKUP");
    if (
      host.platform &&
      submission.platform &&
      host.platform !== submission.platform
    ) {
      flags.add("PLATFORM_MISMATCH");
    }
  }

  const vPost =
    isPost && canonical
      ? (context.verificationPosts.find(
          (row) => row.canonical_post_id === canonical,
        ) ?? null)
      : null;

  if (vPost && !flags.has("ACCESS_RESTRICTED") && !flags.has("ACCESS_DELETED")) {
    const fromVisibility = accessFlag(vPost.visibility);
    if (fromVisibility) flags.add(fromVisibility);
  }

  const actionByImage =
    !isPost && imageStem(submission.image_file)
      ? (context.verificationActions ?? []).find(
          (row) =>
            row.action_id.toUpperCase() ===
            imageStem(submission.image_file).toUpperCase(),
        ) ?? null
      : null;

  if (isPost && vPost && vPost.owner_account_id !== submission.account_claim) {
    flags.add("AUTHOR_MISMATCH");
  }
  if (
    actionByImage &&
    actionByImage.account_id &&
    actionByImage.account_id !== submission.account_claim
  ) {
    flags.add("AUTHOR_MISMATCH");
  }

  if (
    isPost &&
    vPost?.post_type &&
    submission.post_type_claim &&
    vPost.post_type !== submission.post_type_claim
  ) {
    flags.add("POST_TYPE_MISMATCH");
  }

  if (isPost && vPost?.published_at && submission.submitted_at) {
    try {
      if (
        toLocalDate(vPost.published_at) !== toLocalDate(submission.submitted_at)
      ) {
        flags.add("PUBLISHED_DAY_MISMATCH");
      }
    } catch {
      // Ignore unparseable observation timestamps.
    }
  }

  if (!imageName) {
    flags.add("MISSING_IMAGE");
  } else if (
    isPost &&
    canonical &&
    imageName &&
    isNamedEvidenceFile(imageName) &&
    imageCanonicalStem(imageName).toUpperCase() !== canonical.toUpperCase()
  ) {
    flags.add("IMAGE_CANONICAL_MISMATCH");
  }

  if (imageName && isCropFile(imageName)) {
    flags.add("NEAR_DUPLICATE_IMAGE_SUSPECTED");
  }

  const ownHash = imageHashOf(imageName, context.imageHashes);
  if (imageName) {
    const reused = context.submissions.some((other) => {
      if (other.submission_id === submission.submission_id) return false;
      if (!earlierThan(other, submission)) return false;
      if (fileBase(other.image_file).toLowerCase() === imageName.toLowerCase()) {
        return true;
      }
      const otherHash = imageHashOf(other.image_file, context.imageHashes);
      return Boolean(ownHash && otherHash && ownHash === otherHash);
    });
    if (reused) flags.add("IMAGE_REUSED");
  }

  let duplicateOfId: string | null = null;
  if (isPost && canonical) {
    const peers = context.submissions.filter((other) => {
      if (other.metric !== "POST") return false;
      if (other.platform !== submission.platform) return false;
      return resolveCanonicalId(other.submitted_url, context.urlLookup) === canonical;
    });
    const eligible = peers.filter((other) => {
      if (vPost && other.account_claim !== vPost.owner_account_id) return false;
      if (
        imageCanonicalStem(other.image_file).toUpperCase() !==
          canonical.toUpperCase() &&
        fileBase(other.image_file)
      ) {
        return false;
      }
      return true;
    });
    const primary = [...eligible].sort((a, b) =>
      earlierThan(a, b) ? -1 : earlierThan(b, a) ? 1 : 0,
    )[0];
    const isPrimary = primary?.submission_id === submission.submission_id;
    const ownPostId = `PV-${submission.submission_id}`;
    const verifiedPost = (context.existingPosts ?? []).some((post) => {
      if (!post.canonical_post_id || post.canonical_post_id !== canonical) {
        return false;
      }
      if (post.platform && post.platform !== submission.platform) return false;
      if ((post.evidence_status ?? "") !== "VERIFIED") return false;
      if (post.post_id && post.post_id === ownPostId) return false;
      return true;
    });
    const verifiedSibling = peers.some(
      (other) =>
        other.submission_id !== submission.submission_id &&
        (other.status ?? "") === "VERIFIED",
    );
    const otherPeers = peers.some(
      (other) => other.submission_id !== submission.submission_id,
    );
    // Non-primary claims of the same canonical are duplicates. A canonical
    // already promoted as VERIFIED blocks every further claim, including
    // the owner row, so POST is not counted twice.
    if (verifiedPost || verifiedSibling || (!isPrimary && otherPeers)) {
      flags.add("DUPLICATE_CANONICAL_POST");
      if (!isPrimary && primary?.submission_id) {
        duplicateOfId = primary.submission_id;
      } else {
        const sibling = peers.find(
          (other) =>
            other.submission_id !== submission.submission_id &&
            (other.status ?? "").toUpperCase() === "VERIFIED",
        );
        duplicateOfId = sibling?.submission_id ?? primary?.submission_id ?? null;
      }
    }
  }

  if (ACTION_METRICS.has(metric)) {
    const others = context.submissions.filter(
      (other) =>
        other.submission_id !== submission.submission_id &&
        holdsActionSlot(other.status) &&
        sameActionReport(
          submission,
          other,
          context.urlLookup,
          context.companyPosts,
        ),
    );
    const earlier = others
      .filter((other) => earlierThan(other, submission))
      .sort((a, b) => (earlierThan(a, b) ? -1 : 1));
    const verifiedOther = others.find(
      (other) => (other.status ?? "").toUpperCase() === "VERIFIED",
    );
    if (earlier.length > 0 || verifiedOther) {
      flags.add("DUPLICATE_ACTION");
      duplicateOfId = earlier[0]?.submission_id ?? verifiedOther?.submission_id ?? null;
    }
  }

  // Window follows the observed publish time. The click-time stamp is not
  // the activity time, so a morning submit must not become "Ngoài giờ".
  const observedAt = isPost ? (vPost?.published_at ?? null) : null;
  const observedTypeForWindow = vPost?.post_type || submission.post_type_claim;
  const windowRule = observedAt
    ? windowFor(
        context.rules,
        metric,
        observedTypeForWindow,
        (() => {
          try {
            return toLocalDate(observedAt);
          } catch {
            return null;
          }
        })(),
      )
    : null;
  const inWindow = observedAt
    ? activityInWindow({
        metric,
        postType: observedTypeForWindow,
        occurredAt: observedAt,
        rules: context.rules,
      })
    : true;
  if (isPost && observedAt && windowRule && !inWindow) {
    flags.add("OUT_OF_WINDOW");
  }

  const companyId = claimedCompanyId;
  if (companyId && context.companyPosts) {
    const company = context.companyPosts.find(
      (row) => row.company_post_id === companyId,
    );
    if (!company) flags.add("UNKNOWN_COMPANY_POST");
    else {
      if (company.approval && company.approval !== "APPROVED") {
        flags.add("COMPANY_POST_NOT_APPROVED");
      }
      if (company.platform && company.platform !== submission.platform) {
        flags.add("COMPANY_POST_PLATFORM_MISMATCH");
      }
    }
  }

  const ordered = orderFlags(flags);
  const observedClock = observedAt ? localHm(observedAt) : "";
  const windowText =
    windowRule?.start && windowRule.end
      ? `${windowRule.start}–${windowRule.end}`
      : "";
  const messages = ordered.map((flag) => {
    if (flag === "PLATFORM_MISMATCH") {
      const observed = url.hit?.platform || hostPlatform;
      if (observed) {
        return `Lệch nền tảng: khai ${submission.platform}, link ${observed}`;
      }
    }
    if (flag === "INVALID_URL" && invalidHost) {
      return `URL không hợp lệ: ${invalidHost} không phải link bài Facebook, TikTok, YouTube hay Zalo`;
    }
    if (flag === "COMPANY_SOURCE_MISMATCH" && claimedCompanyId && resolvedCompanyId) {
      return `Link lệch bài nguồn: khai ${claimedCompanyId}, link trỏ ${resolvedCompanyId}`;
    }
    if (flag === "MISSING_IMAGE") {
      return "Thiếu ảnh, thiếu căn cứ";
    }
    if (flag === "AUTHOR_MISMATCH" && vPost?.owner_account_id) {
      return `Sai chủ tài khoản: khai ${submission.account_claim || "—"}, nguồn ${vPost.owner_account_id}`;
    }
    if (flag === "DUPLICATE_CANONICAL_POST" && canonical) {
      return duplicateOfId
        ? `Trùng ID bài ${canonical} (hồ sơ gốc ${duplicateOfId})`
        : `Trùng ID bài ${canonical}`;
    }
    if (flag === "DUPLICATE_ACTION") {
      return duplicateOfId
        ? `Trùng báo cáo với ${duplicateOfId}`
        : "Trùng báo cáo";
    }
    if (flag === "OUT_OF_WINDOW" && observedClock && windowText) {
      return `Ngoài giờ: nguồn ${observedClock}, khung ${windowText}`;
    }
    if (flag === "IMAGE_REUSED") {
      return canonical
        ? `Ảnh dùng lại (trùng ảnh đã nộp cho ${canonical})`
        : "Ảnh dùng lại";
    }
    return warningLabel(flag);
  });
  const observedAccount = isPost
    ? (vPost?.owner_account_id ?? null)
    : (actionByImage?.account_id ?? null);
  const observedType = isPost
    ? (vPost?.post_type ?? null)
    : (actionByImage?.action ?? null);
  const observedImage = isPost
    ? canonical
    : (actionByImage?.action_id ?? null);

  return {
    canonicalObjectId: canonical,
    flags: ordered,
    messages,
    hardBlocks: ordered.filter((flag) => isHardFlag(flag, metric)),
    duplicateOfId,
    inWindow,
    comparison: {
      account: {
        claimed: blank(submission.account_claim),
        observed: observedAccount,
      },
      postType: {
        claimed: isPost ? blank(submission.post_type_claim) : metric,
        observed: observedType,
      },
      canonical: {
        claimed: !isPost ? (claimedCompanyId ?? canonical) : canonical,
        observed: !isPost
          ? (resolvedCompanyId ?? canonical)
          : (vPost?.canonical_post_id ?? canonical),
      },
      image: {
        claimed: imageName || null,
        observed: observedImage,
      },
    },
  };
}
