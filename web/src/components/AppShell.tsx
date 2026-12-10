import { Suspense } from "react";
import { type ScreenId } from "@/lib/access";
import type { DemoRole } from "@/lib/types";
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
 * Filter navigations soft-load content via skeleton (PendingNavigation).
 */
export function AppShell({
  children,
  title,
  crumb,
  active,
  role,
  searchParams,
  showFilters = true,
  showPlatformFilter = true,
  exportLevel,
}: {
  children: React.ReactNode;
  title: string;
  crumb: string;
  active: ScreenId;
  role: DemoRole;
  searchParams: URLSearchParams;
  showFilters?: boolean;
  showPlatformFilter?: boolean;
  exportLevel?: "company" | "department" | "employee";
}) {
  const allowScopeFilters = role !== "broker";
  const allowDeptPick = role === "executive";

  return (
    <div className="app-shell">
      <TopBar role={role} active={active} searchParams={searchParams} />

      <div className="shell-body">
        <AgentChat query={searchParams.toString()} />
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

            <PendingNavigationProvider>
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
                    showPlatformFilter={showPlatformFilter}
                  />
                </Suspense>
              ) : null}

              <PendingContent>{children}</PendingContent>
            </PendingNavigationProvider>
          </div>
        </div>
      </div>
    </div>
  );
}
