import { parseAppFilters } from "./filters";
import { toLocalDate } from "./timeWindow";

/**
 * Session card for one chat turn.
 * Employee and department figures are not inlined; tools in agentServices read them.
 */
export type AgentSessionCard = {
  session: {
    role: string;
    brokerId: string;
    departmentId: string;
    pilotOnly: boolean;
    /** Vietnam calendar day. This is "hôm nay", not the screen filter. */
    today: string;
    /** Period selected on the screen. Not the calendar day unless today falls inside it. */
    dateFrom: string;
    dateTo: string;
    filterDept: string | null;
    filterBroker: string | null;
    team: string | null;
    dataScope: "employee" | "department" | "filter";
  };
  pageQuery: string;
  links: Record<string, string>;
  note: string;
};

const LINK_PATHS = [
  "/monitor",
  "/queue",
  "/rules",
  "/audit",
  "/records",
  "/catalog",
  "/import",
] as const;

function withPageQuery(path: string, pageQuery: string): string {
  return pageQuery ? `${path}?${pageQuery}` : path;
}

/**
 * Role, period, filters, and in-app links. No KPI rows.
 */
export function loadAgentContext(pageQuery: string): AgentSessionCard {
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const links: Record<string, string> = {};
  for (const path of LINK_PATHS) {
    links[path.slice(1)] = withPageQuery(path, pageQuery);
  }
  const dataScope =
    filters.role === "broker" ? "employee" : filters.role === "manager" ? "department" : "filter";

  return {
    session: {
      role: filters.role,
      brokerId: filters.brokerId,
      departmentId: filters.departmentId,
      pilotOnly: filters.pilotOnly,
      today: toLocalDate(new Date().toISOString()),
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      filterDept: filters.filterDept ?? null,
      filterBroker: filters.filterBroker ?? null,
      team: filters.team ?? null,
      dataScope,
    },
    pageQuery,
    links,
    note:
      dataScope === "employee"
        ? "Phạm vi số liệu là một nhân viên. today là ngày lịch. dateFrom và dateTo chỉ là kỳ đang lọc trên màn hình. Gọi today_tasks cho việc hôm nay."
        : "brokerId trong phiên không thu hẹp danh sách khi dataScope khác employee. today là ngày lịch. dateFrom và dateTo chỉ là kỳ đang lọc trên màn hình.",
  };
}
