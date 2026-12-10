import { AppShell } from "@/components/AppShell";
import { CatalogTabs } from "@/components/CatalogTabs";
import { SoftLink } from "@/components/SoftLink";
import { withFilters } from "@/lib/filters";
import { requireScreen } from "@/lib/guard";
import { listBrokers, listRules } from "@/lib/queries";
import { createServerClient } from "@/lib/supabase/server";

type Tab = "brokers" | "accounts" | "posts" | "rules";

/**
 * Master data screen — môi giới, tài khoản, bài công ty, quy định hiệu lực.
 */
export default async function CatalogPage() {
  const filters = await requireScreen("catalog");
  const tab = ((filters.tab as Tab) || "brokers") as Tab;

  const brokers = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId:
      filters.role === "manager"
        ? filters.departmentId
        : filters.filterDept,
    team: filters.team,
    brokerId: filters.filterBroker,
    session: filters.session,
  });
  const brokerIds = brokers.map((b) => b.broker_id);

  const supabase = createServerClient();
  const rules = await listRules();

  let accounts: Record<string, unknown>[] = [];
  let posts: Record<string, unknown>[] = [];

  if (tab === "accounts" && brokerIds.length) {
    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < brokerIds.length; i += 80) {
      const chunk = brokerIds.slice(i, i + 80);
      const { data, error } = await supabase
        .from("accounts")
        .select("*")
        .in("broker_id", chunk)
        .order("account_id");
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
    }
    accounts = rows;
  }

  if (tab === "posts") {
    const { data, error } = await supabase
      .from("company_posts")
      .select("*")
      .order("assigned_date", { ascending: true });
    if (error) throw new Error(error.message);
    posts = data ?? [];
  }

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "brokers", label: "Môi giới", count: brokers.length },
    { id: "accounts", label: "Tài khoản công việc" },
    { id: "posts", label: "Bài công ty" },
    { id: "rules", label: "Quy định hiệu lực", count: rules.length },
  ];

  return (
    <AppShell
      title="Danh mục"
      crumb={`${filters.role === "manager" ? "Trưởng phòng" : "Ban điều hành"} › Danh mục`}
      active="catalog"
      role={filters.role}
      brokerId={filters.brokerId}
      departmentId={filters.departmentId}
      showFilters={tab === "brokers" || tab === "accounts"}
      showPlatformFilter={false}
    >
      <CatalogTabs tabs={tabs} active={tab} />

      {tab === "brokers" ? (
        <div className="tw card" style={{ padding: 0 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên</th>
                <th>Phòng</th>
                <th>Team</th>
                <th>Pilot</th>
                <th>Active</th>
                <th>Consent</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {brokers.map((b) => (
                <tr key={b.broker_id}>
                  <td>
                    <b>{b.broker_id}</b>
                  </td>
                  <td>{b.display_name}</td>
                  <td>
                    {b.department_id}
                    <small style={{ display: "block", color: "var(--muted)" }}>
                      {b.department_name}
                    </small>
                  </td>
                  <td>{b.team}</td>
                  <td>{b.pilot ? <em className="tag">Pilot</em> : "—"}</td>
                  <td>{b.active ? "Yes" : "No"}</td>
                  <td>{b.consent_scope}</td>
                  <td>
                    <SoftLink
                      className="lk"
                      href={withFilters("/monitor", undefined, {
                        broker: b.broker_id,
                        filterDept: b.department_id,
                        team: b.team,
                      })}
                    >
                      KPI ›
                    </SoftLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "accounts" ? (
        <div className="tw card" style={{ padding: 0 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Account</th>
                <th>Broker</th>
                <th>Nền tảng</th>
                <th>URL</th>
                <th>Độ phủ LIKE/SHARE/COMMENT/POST</th>
                <th>Authorized</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={String(a.account_id)}>
                  <td>
                    <b>{String(a.account_id)}</b>
                  </td>
                  <td>{String(a.broker_id)}</td>
                  <td>{String(a.platform)}</td>
                  <td>
                    <small style={{ wordBreak: "break-all" }}>
                      {String(a.account_url ?? "")}
                    </small>
                  </td>
                  <td>
                    {String(a.like_coverage)} · {String(a.share_coverage)} ·{" "}
                    {String(a.comment_coverage)} · {String(a.post_coverage)}
                  </td>
                  <td>{a.authorized_mock ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "posts" ? (
        <div className="tw card" style={{ padding: 0 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Mã bài</th>
                <th>Ngày giao</th>
                <th>Nền tảng</th>
                <th>Chủ đề</th>
                <th>Duyệt</th>
                <th>Cho phép</th>
                <th>URL</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={String(p.company_post_id)}>
                  <td>
                    <b>{String(p.company_post_id)}</b>
                  </td>
                  <td>{String(p.assigned_date)}</td>
                  <td>{String(p.platform)}</td>
                  <td>{String(p.topic ?? "")}</td>
                  <td>{String(p.approval)}</td>
                  <td>
                    {[
                      p.allow_like ? "LIKE" : null,
                      p.allow_share ? "SHARE" : null,
                      p.allow_comment ? "COMMENT" : null,
                      p.allow_adapt ? "ADAPT" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </td>
                  <td>
                    <small style={{ wordBreak: "break-all" }}>
                      {String(p.post_url ?? "")}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "rules" ? (
        <div className="card">
          <div className="hd">
            <h2>Quy định đang hiệu lực</h2>
            {filters.role === "executive" || filters.role === "reviewer" ? (
              <SoftLink className="lk" href="/rules">
                Sửa quy định ›
              </SoftLink>
            ) : null}
          </div>
          <div className="tw" style={{ border: "none" }}>
            <table className="data" style={{ minWidth: 0 }}>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Chỉ tiêu</th>
                  <th>Loại bài</th>
                  <th>Tối thiểu / ngày</th>
                  <th>Khung giờ</th>
                  <th>Hiệu lực từ</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.rule_id}>
                    <td>
                      <b>{r.rule_id}</b>
                    </td>
                    <td>{r.metric}</td>
                    <td>{r.post_type || "—"}</td>
                    <td>≥ {r.min_per_day}</td>
                    <td>
                      {r.window_start
                        ? `${r.window_start}–${r.window_end}`
                        : "Không giới hạn giờ"}
                    </td>
                    <td>{r.effective_from}</td>
                    <td>{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
