const METRIC_HINT: Record<string, string> = {
  LIKE: "LIKE — Thích",
  SHARE: "SHARE — Chia sẻ",
  COMMENT: "COMMENT — Bình luận",
  POST: "POST — Đăng bài",
};

const METRIC_PATH: Record<string, string> = {
  LIKE: "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z",
  SHARE:
    "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A2.99 2.99 0 0 0 18 7.91c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81A2.99 2.99 0 0 0 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.15c-.05.21-.08.43-.08.66 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
  COMMENT:
    "M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z",
  POST: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10H7v-2h10v2zm0-4H7V7h10v2z",
};

/** Short label for KPI chips (matches metric code). */
export function metricLabel(metric: string): string {
  return metric;
}

/** Metric action icon — same glyphs as hàng đợi duyệt. */
export function MetricIcon({
  metric,
  size = 16,
  className = "queue-metric-ico",
}: {
  metric: string;
  size?: number;
  className?: string;
}) {
  const title = METRIC_HINT[metric] ?? metric;
  const path = METRIC_PATH[metric];
  return (
    <span className={className} title={title} aria-label={title}>
      {path ? (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path fill="currentColor" d={path} />
        </svg>
      ) : (
        metric
      )}
    </span>
  );
}
