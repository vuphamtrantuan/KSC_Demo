import type { DemoRole, SessionContext } from "./types";

export const DEMO_ROLES: { id: DemoRole; label: string }[] = [
  { id: "executive", label: "Ban điều hành" },
  { id: "manager", label: "Trưởng phòng" },
  { id: "broker", label: "Môi giới" },
  { id: "reviewer", label: "Reviewer" },
];

/**
 * Build a demo session from role switcher + optional scope ids.
 */
export function buildSession(
  role: DemoRole,
  brokerId?: string,
  departmentId?: string,
): SessionContext {
  return { role, brokerId, departmentId };
}

/**
 * Return true if the session may see the given broker row.
 */
export function canViewBroker(
  session: SessionContext,
  broker: { broker_id: string; department_id: string },
): boolean {
  if (session.role === "executive" || session.role === "reviewer") return true;
  if (session.role === "manager") {
    return (
      !!session.departmentId && broker.department_id === session.departmentId
    );
  }
  if (session.role === "broker") {
    return !!session.brokerId && broker.broker_id === session.brokerId;
  }
  return false;
}
