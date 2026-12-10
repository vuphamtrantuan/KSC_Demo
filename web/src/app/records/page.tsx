import { AppShell } from "@/components/AppShell";
import { EvidenceThumb } from "@/components/EvidenceThumb";
import { RecordsFocus } from "@/components/RecordsFocus";
import { ALL_PLATFORMS } from "@/lib/filters";
import { requireScreen } from "@/lib/guard";
import { resolveRecordImageSrc } from "@/lib/imagesRef";
import { toSearchParams } from "@/lib/params";
import { listBrokers, listRules } from "@/lib/queries";
import { findRule } from "@/lib/scoring";
import { createServerClient } from "@/lib/supabase/server";
import { isInWindow } from "@/lib/timeWindow";

/** dd/mm/yyyy HH:mm (Vietnam). */
function formatWhen(iso: string) {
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

function statusClass(status: string) {
  const s = status.toUpperCase();
  if (s === "VERIFIED") return "tone-ok";
  if (s === "PENDING") return "tone-pend";
  if (s === "REJECTED" || s === "UNAVAILABLE") return "tone-miss";
  return "";
}

function postTypeLabel(raw: string) {
  if (raw === "COMPANY_ADAPTED") return "Chế biến";
  if (raw === "SELF_CREATED") return "Tự phát triển";
  return raw || "—";
}

/**
 * Bản ghi chứng cứ — nhật ký 4 chỉ tiêu / 2 loại bài / nền tảng / đúng giờ·sai giờ.
 */
export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  const filters = requireScreen(sp, "records");
  const focusId = sp.get("focus");
  const brokers = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId:
      filters.filterDept ||
      (filters.role === "manager" ? filters.departmentId : undefined),
    brokerId:
      filters.role === "broker" ? filters.brokerId : filters.filterBroker,
    team: filters.team,
    session: filters.session,
  });
  const ids = brokers.map((b) => b.broker_id);
  const supabase = createServerClient();
  const rules = await listRules();

  let interactions: Record<string, unknown>[] = [];
  let posts: Record<string, unknown>[] = [];
  if (ids.length) {
    let iq = supabase
      .from("interaction_events")
      .select("*")
      .in("broker_id", ids.slice(0, 100))
      .gte("local_date", filters.dateFrom)
      .lte("local_date", filters.dateTo)
      .order("occurred_at", { ascending: false })
      .limit(100);
    let pq = supabase
      .from("post_events")
      .select("*")
      .in("broker_id", ids.slice(0, 100))
      .gte("local_date", filters.dateFrom)
      .lte("local_date", filters.dateTo)
      .order("occurred_at", { ascending: false })
      .limit(100);
    if (filters.platforms.length < ALL_PLATFORMS.length) {
      iq = iq.in("platform", filters.platforms);
      pq = pq.in("platform", filters.platforms);
    }
    const [iRes, pRes] = await Promise.all([iq, pq]);
    interactions = iRes.data ?? [];
    posts = pRes.data ?? [];
  }

  return (
    <AppShell
      title="Bản ghi chứng cứ"
      crumb="Bản ghi chứng cứ"
      active="records"
      role={filters.role}
      searchParams={sp}
    >
      <div className="records-stack">
        <RecordsFocus focusId={focusId} />
        <section className="card">
          <div className="hd">
            <h2>Tương tác (LIKE / SHARE / COMMENT)</h2>
            <small>{interactions.length} bản ghi</small>
          </div>
          <div className="tw" style={{ border: "none", borderRadius: 0 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Ảnh</th>
                  <th>Thời điểm</th>
                  <th>Broker</th>
                  <th>Chỉ tiêu</th>
                  <th>Nền tảng</th>
                  <th>Bài nguồn</th>
                  <th>Tài khoản</th>
                  <th>Trùng?</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {interactions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="sub">
                      Không có tương tác trong kỳ lọc.
                    </td>
                  </tr>
                ) : (
                  interactions.map((r) => {
                    const status = String(r.evidence_status ?? "");
                    const dup = Boolean(r.is_duplicate);
                    const id = String(r.event_id);
                    const focused = focusId === id;
                    const thumb = resolveRecordImageSrc({
                      kind: "interaction",
                      id,
                      url: r.evidence_url ? String(r.evidence_url) : null,
                    });
                    return (
                      <tr
                        key={id}
                        data-record-id={id}
                        className={focused ? "rec-focus" : undefined}
                      >
                        <td>
                          <EvidenceThumb src={thumb} alt={`Minh chứng ${id}`} />
                        </td>
                        <td>{formatWhen(String(r.occurred_at ?? ""))}</td>
                        <td>{String(r.broker_id)}</td>
                        <td>{String(r.action)}</td>
                        <td>{String(r.platform)}</td>
                        <td>{String(r.company_post_id ?? "—")}</td>
                        <td>{String(r.account_id ?? "—")}</td>
                        <td>{dup ? "Trùng" : "—"}</td>
                        <td>
                          <span className={`rec-status ${statusClass(status)}`}>
                            {status || "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="hd">
            <h2>Bài đăng (POST · chế biến / tự phát triển)</h2>
            <small>{posts.length} bản ghi</small>
          </div>
          <div className="tw" style={{ border: "none", borderRadius: 0 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Ảnh</th>
                  <th>Thời điểm</th>
                  <th>Broker</th>
                  <th>Loại bài</th>
                  <th>Nền tảng</th>
                  <th>Tài khoản</th>
                  <th>Bài nguồn</th>
                  <th>Giờ</th>
                  <th>Trùng?</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {posts.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="sub">
                      Không có bài đăng trong kỳ lọc.
                    </td>
                  </tr>
                ) : (
                  posts.map((r) => {
                    const status = String(r.evidence_status ?? "");
                    const postType = String(r.post_type ?? "");
                    const localDate = String(r.local_date ?? "");
                    const rule = findRule(
                      rules,
                      "POST",
                      postType,
                      localDate || undefined,
                    );
                    const hasWindow = Boolean(
                      rule?.window_start &&
                        rule.window_end &&
                        !(
                          rule.window_start === "00:00" &&
                          rule.window_end === "24:00"
                        ),
                    );
                    const inWin =
                      hasWindow && r.occurred_at
                        ? isInWindow(
                            String(r.occurred_at),
                            rule?.window_start ?? null,
                            rule?.window_end ?? null,
                          )
                        : null;
                    const dup = Boolean(r.is_duplicate);
                    const id = String(r.post_id);
                    const focused = focusId === id;
                    const thumb = resolveRecordImageSrc({
                      kind: "post",
                      id,
                      url: r.post_url ? String(r.post_url) : null,
                    });
                    return (
                      <tr
                        key={id}
                        data-record-id={id}
                        className={focused ? "rec-focus" : undefined}
                      >
                        <td>
                          <EvidenceThumb src={thumb} alt={`Minh chứng ${id}`} />
                        </td>
                        <td>{formatWhen(String(r.occurred_at ?? ""))}</td>
                        <td>{String(r.broker_id)}</td>
                        <td>{postTypeLabel(postType)}</td>
                        <td>{String(r.platform)}</td>
                        <td>{String(r.account_id ?? "—")}</td>
                        <td>
                          {postType === "COMPANY_ADAPTED"
                            ? String(r.company_post_id ?? "—")
                            : "—"}
                        </td>
                        <td>
                          {!hasWindow ? (
                            "—"
                          ) : inWin ? (
                            <span className="rec-status tone-ok">Đúng giờ</span>
                          ) : (
                            <span className="rec-status tone-miss">Sai giờ</span>
                          )}
                        </td>
                        <td>{dup ? "Trùng" : "—"}</td>
                        <td>
                          <span className={`rec-status ${statusClass(status)}`}>
                            {status || "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
