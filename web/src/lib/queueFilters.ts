import { warningLabels } from "./evidenceAssess";
import { toLocalDate } from "./timeWindow";

export const QUEUE_STATUSES = [
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "UNAVAILABLE",
] as const;

export const QUEUE_METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;

/** Same words on the filter chips and the submission card. */
export function queueStatusLabel(status: string): string {
  switch (status.toUpperCase()) {
    case "PENDING":
      return "Đang chờ duyệt";
    case "VERIFIED":
      return "Đã duyệt";
    case "REJECTED":
      return "Từ chối";
    case "UNAVAILABLE":
      return "Không thể xác minh";
    default:
      return status || "—";
  }
}

export type QueueStatusFilter = (typeof QUEUE_STATUSES)[number] | "all";
export type QueueMetricFilter = (typeof QUEUE_METRICS)[number] | "all";
export type QueueWarnFilter = "all" | "yes" | "no";

/** Filters that apply to the rendered review queue. */
export type QueueFilters = {
  status: QueueStatusFilter;
  /** Inclusive submitted_at day in Asia/Ho_Chi_Minh. Empty when every day is shown. */
  dateFrom: string;
  dateTo: string;
  metric: QueueMetricFilter;
  warn: QueueWarnFilter;
  find: string;
  /** True when qFrom/qTo override the shell period. */
  dateNarrowed: boolean;
};

export type QueueFilterRow = {
  submission_id?: unknown;
  broker_id?: unknown;
  account_claim?: unknown;
  company_post_id?: unknown;
  metric?: unknown;
  status?: unknown;
  submitted_at?: unknown;
  warning_flags?: unknown;
};

type AssessedFlags = {
  flags: string[];
  messages: string[];
};

/**
 * Read YYYY-MM-DD. Anything else is ignored so a bad param cannot blank the list.
 */
function ymd(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

type QueueFilterSource = {
  qStatus?: string | null;
  qMetric?: string | null;
  qWarn?: string | null;
  qFrom?: string | null;
  qTo?: string | null;
  qFind?: string | null;
};

/**
 * Queue filters from avi_scope (or a URLSearchParams leftover).
 * Missing status means PENDING. Missing qFrom/qTo means every submitted day.
 * The KPI period on the screen does not hide the queue.
 */
export function parseQueueFilters(
  source: URLSearchParams | QueueFilterSource,
): QueueFilters {
  const get = (key: keyof QueueFilterSource): string | null => {
    if (source instanceof URLSearchParams) return source.get(key);
    const value = source[key];
    return value == null || value === "" ? null : String(value);
  };

  const statusRaw = (get("qStatus") ?? "PENDING").toUpperCase();
  const status: QueueStatusFilter =
    statusRaw === "ALL"
      ? "all"
      : statusRaw === "VERIFIED" ||
          statusRaw === "REJECTED" ||
          statusRaw === "UNAVAILABLE" ||
          statusRaw === "PENDING"
        ? statusRaw
        : "PENDING";

  const metricRaw = (get("qMetric") ?? "").toUpperCase();
  const metric: QueueMetricFilter = QUEUE_METRICS.includes(
    metricRaw as (typeof QUEUE_METRICS)[number],
  )
    ? (metricRaw as (typeof QUEUE_METRICS)[number])
    : "all";

  const warnRaw = (get("qWarn") ?? "all").toLowerCase();
  const warn: QueueWarnFilter =
    warnRaw === "yes" || warnRaw === "no" ? warnRaw : "all";

  let dateFrom = ymd(get("qFrom")) ?? "";
  let dateTo = ymd(get("qTo")) ?? "";
  const dateNarrowed = Boolean(dateFrom || dateTo);
  if (dateNarrowed) {
    if (!dateFrom) dateFrom = dateTo;
    if (!dateTo) dateTo = dateFrom;
    if (dateFrom > dateTo) {
      const swap = dateFrom;
      dateFrom = dateTo;
      dateTo = swap;
    }
  }

  return {
    status,
    dateFrom,
    dateTo,
    metric,
    warn,
    find: (get("qFind") ?? "").trim(),
    dateNarrowed,
  };
}

/**
 * Same condition as the card: labels are shown, or the empty line «Không có cảnh báo».
 */
export function queueCardHasWarning(
  warningFlags: unknown,
  assessed?: AssessedFlags | null,
): boolean {
  const stored = Array.isArray(warningFlags) ? warningFlags.map(String) : [];
  const flags = assessed?.flags ?? stored;
  const labels =
    assessed?.messages && assessed.messages.length > 0
      ? assessed.messages
      : warningLabels(flags);
  return labels.length > 0;
}

/**
 * Vietnam calendar day for submitted_at. Empty when the timestamp is unusable.
 */
function submittedDay(iso: string): string {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return "";
  return toLocalDate(iso);
}

/**
 * Whether one loaded queue row should stay in the rendered list.
 */
export function matchesQueueFilters(
  row: QueueFilterRow,
  assessed: AssessedFlags | undefined,
  filters: QueueFilters,
): boolean {
  if (filters.status !== "all" && text(row.status).toUpperCase() !== filters.status) {
    return false;
  }
  if (filters.metric !== "all" && text(row.metric).toUpperCase() !== filters.metric) {
    return false;
  }

  if (filters.dateNarrowed) {
    const day = submittedDay(text(row.submitted_at));
    if (!day || day < filters.dateFrom || day > filters.dateTo) return false;
  }

  const warned = queueCardHasWarning(row.warning_flags, assessed);
  if (filters.warn === "yes" && !warned) return false;
  if (filters.warn === "no" && warned) return false;

  const needle = filters.find.toLowerCase();
  if (needle) {
    const hay = [
      row.submission_id,
      row.broker_id,
      row.account_claim,
      row.company_post_id,
    ]
      .map((value) => text(value).toLowerCase())
      .join("\n");
    if (!hay.includes(needle)) return false;
  }
  return true;
}
