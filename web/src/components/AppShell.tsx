import { Suspense } from "react";
import { type ScreenId } from "@/lib/access";
import { getScopeCookie } from "@/lib/scopeCookie.server";
import type { DemoRole, SessionContext } from "@/lib/types";
import { AgentChat } from "./AgentChat";
import { ExportMenu } from "./ExportMenu";
import { FilterBar } from "./FilterBar";
import { PendingContent } from "./PendingContent";
import { PendingNavigationProvider } from "./PendingNavigation";
import { TopBar } from "./TopBar";

function FilterBarFallback({
  scope,
  deptPick,
}: {
  scope: boolean;
  deptPick: boolean;
}) {
  const row1 = deptPick ? ["Kỳ", "Phòng"] : ["Kỳ"];
  const row2 = scope ? ["Team", "Nhân viên"] : [];
  return (
    <div className="filters is-loading">
      <div className="filters-row filters-row-period">
        {row1.map((label) => (
          <div key={label} className="f">
            {label}
            <div className="ss ss-skeleton">
              <div className="ss-control ss-control-skeleton">
                <span className="ss-skel-bar" />
              </div>
            </div>
          </div>
        ))}
      </div>
      {row2.length ? (
        <div className="filters-row filters-row-scope">
          {row2.map((label) => (
            <div key={label} className="f">
              {label}
              <div className="ss ss-skeleton">
                <div className="ss-control ss-control-skeleton">
                  <span className="ss-skel-bar" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * App chrome — TopBar, floating assistant, optional FilterBar.
 * Filter state is cookie-only; soft-load content via skeleton.
 * Provider wraps TopBar so feature-nav SoftLinks reset filters + close chat.
 * Reads avi_scope on the server so drill-down pre-fills Phòng/Team/NV.
 */
export async function AppShell({
  children,
  title,
  crumb,
  active,
  role,
  brokerId,
  departmentId,
  showFilters = true,
  showPlatformFilter = true,
  exportLevel,
}: {
  children: React.ReactNode;
  title: string;
  crumb: string;
  active: ScreenId;
  role: DemoRole;
  brokerId?: string;
  departmentId?: string;
  /** @deprecated ignored — filters come from cookies */
  searchParams?: URLSearchParams;
  showFilters?: boolean;
  showPlatformFilter?: boolean;
  exportLevel?: "company" | "department" | "employee";
}) {
  const allowScopeFilters = role !== "broker";
  const allowDeptPick = role === "executive";
  const session: SessionContext = { role };
  if (brokerId) session.brokerId = brokerId;
  if (departmentId) session.departmentId = departmentId;
  const initialScope = await getScopeCookie();

  return (
    <div className="app-shell">
      <PendingNavigationProvider session={session}>
        <TopBar
          role={role}
          active={active}
          brokerId={brokerId}
          departmentId={departmentId}
        />

        <div className="shell-body">
          <AgentChat />
          <div className="main">
            <div className="wrap">
              <div className="crumb">{crumb}</div>
              <div className="tr">
                <h1>{title}</h1>
                {exportLevel ? (
                  <Suspense fallback={null}>
                    <ExportMenu level={exportLevel} />
                  </Suspense>
                ) : null}
              </div>

              {showFilters ? (
                <Suspense
                  fallback={
                    <FilterBarFallback
                      scope={allowScopeFilters}
                      deptPick={allowDeptPick}
                    />
                  }
                >
                  <FilterBar
                    role={role}
                    departmentId={departmentId}
                    showPlatformFilter={showPlatformFilter}
                    initialScope={initialScope}
                  />
                </Suspense>
              ) : null}

              <PendingContent>{children}</PendingContent>
            </div>
          </div>
        </div>
      </PendingNavigationProvider>
    </div>
  );
}
