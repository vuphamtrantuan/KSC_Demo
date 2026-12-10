"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ALL_PLATFORMS } from "@/lib/filters";
import {
  getFilterOptionsCached,
  invalidateFilterOptionsCache,
  peekFilterOptions,
  type FilterOptionsPayload,
} from "@/lib/filterOptionsCache";
import { toLocalDate } from "@/lib/timeWindow";
import { DateRangePicker } from "./DateRangePicker";
import { useSoftNavigate } from "./PendingNavigation";
import { PlatformIcon, platformLabel } from "./PlatformIcon";
import { SearchableSelect } from "./SearchableSelect";

const PERIOD_PRESETS = [
  { id: "today", label: "Hôm nay", days: 1 },
  { id: "7", label: "7 ngày", days: 7 },
  { id: "30", label: "30 ngày", days: 30 },
] as const;

type PeriodId = (typeof PERIOD_PRESETS)[number]["id"] | "range";

/** Shift YYYY-MM-DD by delta days (calendar, UTC noon). */
function addDaysYmd(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function inclusiveDays(from: string, to: string): number {
  const a = new Date(`${from}T12:00:00Z`).getTime();
  const b = new Date(`${to}T12:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

function resolvePeriod(
  raw: string | null,
  dateFrom: string,
  dateTo: string,
): PeriodId {
  if (raw === "today" || raw === "7" || raw === "30" || raw === "range") {
    return raw;
  }
  const today = toLocalDate(new Date().toISOString());
  const span = inclusiveDays(dateFrom, dateTo);
  if (span === 1 && dateFrom === dateTo && dateFrom === today) return "today";
  if (span === 7) return "7";
  if (span === 30) return "30";
  return "range";
}

/**
 * Shared KPI filter bar — period + platforms on first row;
 * Phòng / Team / NV on second (scope) row.
 * Broker: no scope filters (self-only).
 * Manager: locked to own phòng; may filter Team / NV trong phòng.
 */
export function FilterBar({
  role = "executive",
  showPlatformFilter = true,
}: {
  role?: "broker" | "manager" | "executive" | "reviewer";
  /** @deprecated URL is read via useSearchParams; kept for call-site compat */
  query?: string;
  showPlatformFilter?: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate } = useSoftNavigate();
  const allowScope = role !== "broker";
  const allowDeptPick = role === "executive";
  const sessionDept = searchParams.get("departmentId") ?? "";

  const pilot = (searchParams.get("pilot") ?? "1") === "1";
  const dateFrom = searchParams.get("dateFrom") ?? "2026-12-07";
  const dateTo = searchParams.get("dateTo") ?? "2026-12-09";
  const period = resolvePeriod(searchParams.get("period"), dateFrom, dateTo);
  const filterDept = !allowScope
    ? ""
    : role === "manager"
      ? sessionDept
      : (searchParams.get("filterDept") ?? "");
  const team = allowScope ? (searchParams.get("team") ?? "") : "";
  const broker = allowScope ? (searchParams.get("broker") ?? "") : "";
  const platforms = (searchParams.get("platforms") ?? ALL_PLATFORMS.join(","))
    .split(",")
    .filter(Boolean);

  const cached = peekFilterOptions();
  const [options, setOptions] = useState<FilterOptionsPayload>(
    cached ?? { departments: [], teams: [], brokers: [] },
  );
  const [loading, setLoading] = useState(allowScope && !cached);

  useEffect(() => {
    if (!allowScope) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const hadCache = !!peekFilterOptions();
    if (!hadCache) setLoading(true);

    async function load(attempt: number) {
      const data = await getFilterOptionsCached();
      if (cancelled) return;
      if (data.brokers.length === 0 && attempt < 1) {
        invalidateFilterOptionsCache();
        await new Promise((resolve) => setTimeout(resolve, 300));
        return load(attempt + 1);
      }
      setOptions(data);
      setLoading(false);
    }

    void load(0);
    return () => {
      cancelled = true;
    };
  }, [allowScope]);

  const queryKey = searchParams.toString();

  // Scope universe: when pilot mode on, only pilot brokers (and their phòng/team)
  const scopedBrokers = useMemo(() => {
    return options.brokers.filter((b) => (pilot ? !!b.pilot : true));
  }, [options.brokers, pilot]);

  const departmentOptions = useMemo(() => {
    if (!pilot) return options.departments;
    const allowed = new Set(scopedBrokers.map((b) => b.departmentId));
    return options.departments.filter((d) => allowed.has(d.value));
  }, [options.departments, scopedBrokers, pilot]);

  const teamOptions = useMemo(() => {
    const source = filterDept
      ? scopedBrokers.filter((b) => b.departmentId === filterDept)
      : scopedBrokers;
    const teams = new Set(source.map((b) => b.team).filter(Boolean));
    return Array.from(teams)
      .sort()
      .map((t) => ({ value: t, label: t }));
  }, [scopedBrokers, filterDept]);

  const brokerOptions = useMemo(() => {
    return scopedBrokers.filter((b) => {
      if (filterDept && b.departmentId !== filterDept) return false;
      if (team && b.team !== team) return false;
      return true;
    });
  }, [scopedBrokers, filterDept, team]);

  // One-shot URL normalize: role locks + drop selections outside pilot universe
  useEffect(() => {
    const sp = new URLSearchParams(queryKey);
    let dirty = false;

    if (role === "broker") {
      for (const k of ["filterDept", "team", "broker"] as const) {
        if (sp.has(k)) {
          sp.delete(k);
          dirty = true;
        }
      }
    } else if (role === "manager" && sessionDept) {
      if (sp.get("filterDept") !== sessionDept) {
        sp.set("filterDept", sessionDept);
        dirty = true;
      }
    }

    if (allowScope && scopedBrokers.length > 0) {
      const dept = sp.get("filterDept") ?? "";
      const tm = sp.get("team") ?? "";
      const br = sp.get("broker") ?? "";

      if (
        allowDeptPick &&
        dept &&
        !scopedBrokers.some((b) => b.departmentId === dept)
      ) {
        sp.delete("filterDept");
        sp.delete("team");
        sp.delete("broker");
        dirty = true;
      } else if (
        tm &&
        !scopedBrokers.some(
          (b) => b.team === tm && (!dept || b.departmentId === dept),
        )
      ) {
        sp.delete("team");
        sp.delete("broker");
        dirty = true;
      } else if (
        br &&
        !scopedBrokers.some(
          (b) =>
            b.value === br &&
            (!dept || b.departmentId === dept) &&
            (!tm || b.team === tm),
        )
      ) {
        sp.delete("broker");
        dirty = true;
      }

      if (role === "manager" && sessionDept) {
        sp.set("filterDept", sessionDept);
      }
    }

    if (!dirty) return;
    navigate(`${pathname}?${sp.toString()}`, "replace");
  }, [
    role,
    sessionDept,
    allowScope,
    allowDeptPick,
    scopedBrokers,
    queryKey,
    pathname,
    navigate,
  ]);

  const deptLabel =
    departmentOptions.find((d) => d.value === filterDept)?.label ??
    options.departments.find((d) => d.value === filterDept)?.label ??
    filterDept;
  const brokerLabel =
    scopedBrokers.find((b) => b.value === broker)?.label ?? broker;

  // Manager: không chip Phòng (không được bỏ / đổi phòng)
  const activeChips = [
    allowDeptPick && filterDept
      ? { key: "filterDept", label: `Phòng · ${deptLabel}` }
      : null,
    team ? { key: "team", label: `Team · ${team}` } : null,
    broker ? { key: "broker", label: `NV · ${brokerLabel}` } : null,
  ].filter(Boolean) as { key: string; label: string }[];

  function patch(next: Record<string, string | null>) {
    const sp = new URLSearchParams(queryKey);
    Object.entries(next).forEach(([k, v]) => {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    });
    if (role === "manager" && sessionDept) {
      sp.set("filterDept", sessionDept);
    }
    if (role === "broker") {
      sp.delete("filterDept");
      sp.delete("team");
      sp.delete("broker");
    }
    navigate(`${pathname}?${sp.toString()}`);
  }

  function clearScopeFilters() {
    if (role === "manager") {
      patch({ team: null, broker: null });
      return;
    }
    patch({ filterDept: null, team: null, broker: null });
  }

  function clearChip(key: string) {
    if (key === "filterDept") {
      if (!allowDeptPick) return;
      patch({ filterDept: null, team: null, broker: null });
      return;
    }
    if (key === "team") {
      patch({ team: null, broker: null });
      return;
    }
    patch({ broker: null });
  }

  function onDeptChange(v: string) {
    if (!allowDeptPick) return;
    if (!v) {
      patch({ filterDept: null, team: null, broker: null });
      return;
    }
    const next: Record<string, string | null> = { filterDept: v };
    const teamOk =
      !team ||
      scopedBrokers.some((b) => b.departmentId === v && b.team === team);
    const brokerOk =
      !broker ||
      scopedBrokers.some(
        (b) =>
          b.value === broker &&
          b.departmentId === v &&
          (!team || b.team === team),
      );
    if (!teamOk) next.team = null;
    if (!brokerOk) next.broker = null;
    patch(next);
  }

  function onTeamChange(v: string) {
    if (!v) {
      patch({ team: null, broker: null });
      return;
    }
    const next: Record<string, string | null> = { team: v };
    if (role === "manager" && sessionDept) {
      next.filterDept = sessionDept;
    } else {
      const depts = Array.from(
        new Set(
          scopedBrokers
            .filter((b) => b.team === v)
            .map((b) => b.departmentId)
            .filter(Boolean),
        ),
      );
      if (depts.length === 1) {
        next.filterDept = depts[0]!;
      } else if (
        filterDept &&
        !scopedBrokers.some(
          (b) => b.team === v && b.departmentId === filterDept,
        )
      ) {
        next.filterDept = depts[0] ?? null;
      }
    }
    const dept = next.filterDept ?? filterDept;
    const brokerOk =
      !broker ||
      scopedBrokers.some(
        (b) =>
          b.value === broker &&
          b.team === v &&
          (!dept || b.departmentId === dept),
      );
    if (!brokerOk) next.broker = null;
    patch(next);
  }

  function onBrokerChange(v: string) {
    if (!v) {
      patch({ broker: null });
      return;
    }
    const row = scopedBrokers.find((b) => b.value === v);
    if (role === "manager" && sessionDept) {
      if (row && row.departmentId !== sessionDept) return;
      patch({
        broker: v,
        filterDept: sessionDept,
        team: row?.team || team || null,
      });
      return;
    }
    patch({
      broker: v,
      filterDept: row?.departmentId || filterDept || null,
      team: row?.team || team || null,
    });
  }

  function togglePlatform(p: string) {
    const set = new Set(platforms);
    if (set.has(p)) set.delete(p);
    else set.add(p);
    const list = ALL_PLATFORMS.filter((x) => set.has(x));
    patch({ platforms: list.length ? list.join(",") : ALL_PLATFORMS.join(",") });
  }

  function setPeriodPreset(id: Exclude<PeriodId, "range">) {
    if (id === "today") {
      const today = toLocalDate(new Date().toISOString());
      patch({ period: "today", dateFrom: today, dateTo: today });
      return;
    }
    const days = Number(id);
    const to = dateTo || "2026-12-09";
    const from = addDaysYmd(to, -(days - 1));
    patch({ period: id, dateFrom: from, dateTo: to });
  }

  return (
    <div className={`filters ${loading ? "is-loading" : ""}`}>
      <div className="filters-row filters-row-period">
        <div className="chips chips-period" role="group" aria-label="Kỳ báo cáo">
          {PERIOD_PRESETS.map((p) => {
            const on = period === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`chip chip-toggle ${on ? "on" : ""}`}
                aria-pressed={on}
                onClick={() => setPeriodPreset(p.id)}
              >
                {p.label}
              </button>
            );
          })}
          <DateRangePicker
            active={period === "range"}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={({ dateFrom: from, dateTo: to }) =>
              patch({ dateFrom: from, dateTo: to, period: "range" })
            }
          />
        </div>
        {showPlatformFilter ? (
          <div className="f">
            Nền tảng
            <div className="chips chips-platform">
              {ALL_PLATFORMS.map((p) => {
                const on = platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    className={`chip chip-icon ${on ? "on" : ""}`}
                    title={platformLabel(p)}
                    aria-label={platformLabel(p)}
                    aria-pressed={on}
                    onClick={() => togglePlatform(p)}
                  >
                    <PlatformIcon platform={p} />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {allowScope ? (
          <label className="pil">
            <input
              type="checkbox"
              checked={pilot}
              onChange={(e) => patch({ pilot: e.target.checked ? "1" : "0" })}
            />
            Chỉ 20 người pilot
          </label>
        ) : null}
      </div>

      {allowScope ? (
        <div className="filters-row filters-row-scope">
          {allowDeptPick ? (
            <label className="f f-dept">
              Phòng
              <SearchableSelect
                aria-label="Phòng"
                value={filterDept}
                options={departmentOptions}
                loading={loading}
                onChange={onDeptChange}
              />
            </label>
          ) : null}
          <label className="f f-team">
            Team
            <SearchableSelect
              aria-label="Team"
              value={team}
              options={teamOptions}
              loading={loading}
              onChange={onTeamChange}
            />
          </label>
          <label className="f f-broker">
            Nhân viên
            <SearchableSelect
              aria-label="Nhân viên"
              value={broker}
              options={brokerOptions}
              loading={loading}
              onChange={onBrokerChange}
            />
          </label>
        </div>
      ) : null}

      {activeChips.length > 0 ? (
        <div className="filters-active">
          <span className="filters-active-label">Đang lọc</span>
          <div className="filters-active-chips">
            {activeChips.map((c) => (
              <button
                key={c.key}
                type="button"
                className="filters-chip"
                onClick={() => clearChip(c.key)}
                title="Bỏ lọc này"
              >
                {c.label}
                <span aria-hidden>×</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="filters-clear"
            onClick={clearScopeFilters}
          >
            Xóa lọc
          </button>
        </div>
      ) : null}
    </div>
  );
}
