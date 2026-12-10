"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  getFilterOptionsCached,
  invalidateFilterOptionsCache,
  peekFilterOptions,
  type FilterOptionsPayload,
} from "@/lib/filterOptionsCache";
import {
  parseQueueFilters,
  type QueueMetricFilter,
  type QueueStatusFilter,
  type QueueWarnFilter,
} from "@/lib/queueFilters";
import { toLocalDate } from "@/lib/timeWindow";
import type { DemoRole } from "@/lib/types";
import { DateRangePicker } from "./DateRangePicker";
import { useSoftNavigate } from "./PendingNavigation";
import { SearchableSelect } from "./SearchableSelect";

const STATUS_OPTIONS: { id: QueueStatusFilter; label: string }[] = [
  { id: "PENDING", label: "Đang chờ duyệt" },
  { id: "VERIFIED", label: "Đã duyệt" },
  { id: "REJECTED", label: "Từ chối" },
  { id: "UNAVAILABLE", label: "Không thể xác minh" },
  { id: "all", label: "Tất cả" },
];

const METRIC_OPTIONS: { id: QueueMetricFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "LIKE", label: "LIKE" },
  { id: "SHARE", label: "SHARE" },
  { id: "COMMENT", label: "COMMENT" },
  { id: "POST", label: "POST" },
];

const WARN_OPTIONS: { id: QueueWarnFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "yes", label: "Có cảnh báo" },
  { id: "no", label: "Không cảnh báo" },
];

/**
 * Review-queue filters. Writes URL params and leaves session params in place.
 * Department / employee follow the same scope rules as FilterBar.
 */
export function QueueFilters({ role }: { role: DemoRole }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate } = useSoftNavigate();
  const queryKey = searchParams.toString();
  const filters = parseQueueFilters(new URLSearchParams(queryKey));

  const allowScope = role !== "broker";
  const allowDeptPick = role === "executive" || role === "reviewer";
  const sessionDept = searchParams.get("departmentId") ?? "";
  const pilot = (searchParams.get("pilot") ?? "1") === "1";
  const filterDept = !allowScope
    ? ""
    : role === "manager"
      ? sessionDept
      : (searchParams.get("filterDept") ?? "");
  const team = allowScope ? (searchParams.get("team") ?? "") : "";
  const broker = allowScope ? (searchParams.get("broker") ?? "") : "";
  const urlFind = searchParams.get("qFind") ?? "";

  const findRef = useRef(urlFind);
  const findInputRef = useRef<HTMLInputElement>(null);
  const [findDraft, setFindDraft] = useState(urlFind);
  findRef.current = findDraft;

  const cached = peekFilterOptions();
  const [options, setOptions] = useState<FilterOptionsPayload>(
    cached ?? { departments: [], teams: [], brokers: [] },
  );
  const [loading, setLoading] = useState(allowScope && !cached);

  useEffect(() => {
    if (document.activeElement === findInputRef.current) return;
    setFindDraft(urlFind);
  }, [urlFind]);

  useEffect(() => {
    if (!allowScope) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    if (!peekFilterOptions()) setLoading(true);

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

  useEffect(() => {
    const sp = new URLSearchParams(queryKey);
    let dirty = false;

    if (role === "broker") {
      for (const key of ["filterDept", "team", "broker"] as const) {
        if (sp.has(key)) {
          sp.delete(key);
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

  function patch(next: Record<string, string | null>) {
    const sp = new URLSearchParams(queryKey);
    const rawFind = "qFind" in next ? next.qFind : findRef.current;
    const merged: Record<string, string | null> = {
      ...next,
      qFind: (rawFind ?? "").trim() || null,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value === null || value === "") sp.delete(key);
      else sp.set(key, value);
    }
    if (role === "manager" && sessionDept) sp.set("filterDept", sessionDept);
    if (role === "broker") {
      sp.delete("filterDept");
      sp.delete("team");
      sp.delete("broker");
    }
    navigate(`${pathname}?${sp.toString()}`);
  }

  useEffect(() => {
    const trimmed = findDraft.trim();
    const current = new URLSearchParams(queryKey).get("qFind") ?? "";
    if (trimmed === current) return;
    const timer = window.setTimeout(() => {
      patch({ qFind: trimmed || null });
    }, 280);
    return () => window.clearTimeout(timer);
    // patch closes over the latest query string; re-created each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findDraft, queryKey]);

  function setStatus(status: QueueStatusFilter) {
    patch({ qStatus: status === "PENDING" ? null : status });
  }

  function setMetric(metric: QueueMetricFilter) {
    patch({ qMetric: metric === "all" ? null : metric });
  }

  function setWarn(warn: QueueWarnFilter) {
    patch({ qWarn: warn === "all" ? null : warn });
  }

  function onDateChange(next: { dateFrom: string; dateTo: string }) {
    patch({ qFrom: next.dateFrom, qTo: next.dateTo });
  }

  function onDeptChange(value: string) {
    if (!allowDeptPick) return;
    if (!value) {
      patch({ filterDept: null, team: null, broker: null });
      return;
    }
    const next: Record<string, string | null> = { filterDept: value };
    const teamOk =
      !team ||
      scopedBrokers.some((b) => b.departmentId === value && b.team === team);
    const brokerOk =
      !broker ||
      scopedBrokers.some(
        (b) =>
          b.value === broker &&
          b.departmentId === value &&
          (!team || b.team === team),
      );
    if (!teamOk) next.team = null;
    if (!brokerOk) next.broker = null;
    patch(next);
  }

  function onTeamChange(value: string) {
    if (!value) {
      patch({ team: null, broker: null });
      return;
    }
    const next: Record<string, string | null> = { team: value };
    if (role === "manager" && sessionDept) {
      next.filterDept = sessionDept;
    } else {
      const depts = Array.from(
        new Set(
          scopedBrokers
            .filter((b) => b.team === value)
            .map((b) => b.departmentId)
            .filter(Boolean),
        ),
      );
      if (depts.length === 1) next.filterDept = depts[0]!;
      else if (
        filterDept &&
        !scopedBrokers.some(
          (b) => b.team === value && b.departmentId === filterDept,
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
          b.team === value &&
          (!dept || b.departmentId === dept),
      );
    if (!brokerOk) next.broker = null;
    patch(next);
  }

  function onBrokerChange(value: string) {
    if (!value) {
      patch({ broker: null });
      return;
    }
    const row = scopedBrokers.find((b) => b.value === value);
    if (role === "manager" && sessionDept) {
      if (row && row.departmentId !== sessionDept) return;
      patch({
        broker: value,
        filterDept: sessionDept,
        team: row?.team || team || null,
      });
      return;
    }
    patch({
      broker: value,
      filterDept: row?.departmentId || filterDept || null,
      team: row?.team || team || null,
    });
  }

  const dirty =
    filters.status !== "PENDING" ||
    filters.dateNarrowed ||
    filters.metric !== "all" ||
    filters.warn !== "all" ||
    filters.find.length > 0 ||
    Boolean(team || broker || (allowDeptPick && filterDept));

  function clearFilters() {
    findRef.current = "";
    setFindDraft("");
    patch({
      qStatus: null,
      qFrom: null,
      qTo: null,
      qMetric: null,
      qWarn: null,
      qFind: null,
      team: null,
      broker: null,
      ...(allowDeptPick ? { filterDept: null } : {}),
    });
  }

  return (
    <div className={`filters queue-filters ${loading ? "is-loading" : ""}`}>
      <div className="filters-row">
        <div className="f">
          Trạng thái
          <div className="chips chips-period" role="group" aria-label="Trạng thái">
            {STATUS_OPTIONS.map((option) => {
              const on = filters.status === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`chip chip-toggle ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => setStatus(option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="f">
          Cảnh báo
          <div className="chips chips-period" role="group" aria-label="Cảnh báo">
            {WARN_OPTIONS.map((option) => {
              const on = filters.warn === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`chip chip-toggle ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => setWarn(option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="filters-row filters-row-period">
        <div className="f">
          Loại việc
          <div className="chips chips-period" role="group" aria-label="Loại việc">
            {METRIC_OPTIONS.map((option) => {
              const on = filters.metric === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`chip chip-toggle ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => setMetric(option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="f f-range">
          Ngày nộp
          <DateRangePicker
            active={filters.dateNarrowed}
            dateFrom={filters.dateNarrowed ? filters.dateFrom : toLocalDate(new Date().toISOString())}
            dateTo={filters.dateNarrowed ? filters.dateTo : toLocalDate(new Date().toISOString())}
            idleLabel="Mọi ngày"
            onChange={onDateChange}
          />
        </label>
        <label className="f f-find">
          Tìm
          <input
            ref={findInputRef}
            type="text"
            value={findDraft}
            placeholder="Mã hồ sơ, nhân viên, tài khoản, bài công ty"
            aria-label="Tìm hồ sơ"
            onChange={(event) => setFindDraft(event.target.value)}
            onBlur={() => {
              const trimmed = findDraft.trim();
              if (trimmed === urlFind) return;
              patch({ qFind: trimmed || null });
            }}
          />
        </label>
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
          {dirty ? (
            <button type="button" className="filters-clear" onClick={clearFilters}>
              Xóa lọc
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
