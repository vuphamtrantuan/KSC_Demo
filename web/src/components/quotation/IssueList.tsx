import type { QuoteIssue } from "@/lib/quotation/types";

/** Errors first, then warnings; each row tagged «Lỗi» / «Cảnh báo». */
export function IssueList({ issues }: { issues: QuoteIssue[] }) {
  const sorted = [...issues].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1,
  );
  return (
    <ul className="qt-issues">
      {sorted.map((i, idx) => (
        <li key={`${idx}-${i.message}`} className={`qt-issue is-${i.severity}`}>
          <b>{i.severity === "error" ? "Lỗi" : "Cảnh báo"}</b>
          <span>{i.message}</span>
        </li>
      ))}
    </ul>
  );
}
