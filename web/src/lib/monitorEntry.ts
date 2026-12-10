import { closeAgentChat } from "./agentChrome";
import { resetScopeCookieClient, type ScopePatch } from "./scopeCookie";
import type { SessionContext } from "./types";

/** Session used when entering Giám sát truyền thông without a prior session. */
export const DEFAULT_MONITOR_SESSION: SessionContext = { role: "executive" };

/**
 * Default scope overrides when entering / switching into a demo session.
 * Written to avi_scope — never to the URL.
 */
export function scopePatchForSession(session: SessionContext): ScopePatch {
  const patch: ScopePatch = {
    pilot: true,
    dateFrom: "2026-12-07",
    dateTo: "2026-12-09",
    period: null,
    team: null,
    broker: null,
    platforms: null,
    metrics: null,
    tab: null,
    focus: null,
    qStatus: null,
    qMetric: null,
    qWarn: null,
    qFrom: null,
    qTo: null,
    qFind: null,
  };
  if (session.role === "manager" && session.departmentId) {
    patch.filterDept = session.departmentId;
  } else {
    patch.filterDept = null;
  }
  return patch;
}

/**
 * Enter monitor or switch feature screen: reset KPI/queue filters to session
 * defaults and close the floating assistant.
 */
export function resetMonitorUi(session: SessionContext): ScopePatch {
  const patch = scopePatchForSession(session);
  resetScopeCookieClient(patch);
  closeAgentChat();
  return patch;
}
