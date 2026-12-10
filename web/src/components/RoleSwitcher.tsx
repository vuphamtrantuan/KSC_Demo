"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { DEMO_ROLES } from "@/lib/rbac";

/**
 * Simulated RBAC switcher persisted in URL search params.
 */
export function RoleSwitcher() {
  const router = useRouter();
  const params = useSearchParams();
  const role = params.get("role") ?? "executive";
  const brokerId = params.get("brokerId") ?? "MG001";
  const departmentId = params.get("departmentId") ?? "PKD01";

  function update(next: Record<string, string>) {
    const sp = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([k, v]) => sp.set(k, v));
    router.push(`?${sp.toString()}`);
  }

  return (
    <div className="rounded-lg border border-line bg-panel p-3 text-sm shadow-sm">
      <p className="mb-2 text-xs tracking-wide text-muted uppercase">Phân quyền mô phỏng</p>
      <div className="flex flex-wrap gap-2">
        <select
          className="rounded border border-line bg-white px-2 py-1"
          value={role}
          onChange={(e) => update({ role: e.target.value })}
        >
          {DEMO_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        {role === "manager" ? (
          <input
            className="w-28 rounded border border-line px-2 py-1"
            value={departmentId}
            onChange={(e) => update({ departmentId: e.target.value })}
            placeholder="PKD01"
          />
        ) : null}
        {role === "broker" ? (
          <input
            className="w-28 rounded border border-line px-2 py-1"
            value={brokerId}
            onChange={(e) => update({ brokerId: e.target.value })}
            placeholder="MG001"
          />
        ) : null}
      </div>
    </div>
  );
}
