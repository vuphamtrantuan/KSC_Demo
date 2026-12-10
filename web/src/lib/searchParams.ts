import type { DemoRole, SessionContext } from "./types";

export function parseFilters(sp: URLSearchParams) {
  const role = (sp.get("role") as DemoRole) || "executive";
  const session: SessionContext = {
    role,
    brokerId: sp.get("brokerId") ?? "MG001",
    departmentId: sp.get("departmentId") ?? "PKD01",
  };

  return {
    pilotOnly: (sp.get("pilot") ?? "1") === "1",
    dateFrom: sp.get("dateFrom") ?? "2026-12-07",
    dateTo: sp.get("dateTo") ?? "2026-12-09",
    departmentId: sp.get("filterDept") || undefined,
    brokerId: sp.get("broker") || undefined,
    team: sp.get("team") || undefined,
    session,
  };
}

export function qs(sp: URLSearchParams) {
  const s = sp.toString();
  return s ? `?${s}` : "";
}
