"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import {
  applyScopePatch,
  DEFAULT_SCOPE,
  readScopeCookieClient,
  SCOPE_CHANGE_EVENT,
  type ScopePatch,
  type ScopeState,
} from "@/lib/scopeCookie";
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
 * Review-queue filters. Writes avi_scope; address bar stays path-only.
 */
export function QueueFilters({
  role,
  departmentId = "",
}: {
  role: DemoRole;
  departmentId?: string;
}) {
  const { applyScope } = useSoftNavigate();
  const [scope, setScope] = useState<ScopeState>(DEFAULT_SCOPE);

  useEffect(() => {
    function onScope(e: Event) {
      const detail = (e as CustomEvent<ScopeState>).detail;
      setScope(detail ?? readScopeCookieClient());
    }
    setScope(readScopeCookieClient());
    window.addEventListener(SCOPE_CHANGE_EVENT, onScope);
    return () => window.removeEventListener(SCOPE_CHANGE_EVENT, onScope);
  }, []);

  const filters = parseQueueFilters(scope);
  const allowScope = role !== "broker";
  const allowDeptPick = role === "executive" || role === "reviewer";
  const sessionDept = departmentId;
  const pilot = scope.pilot;
  const filterDept = !allowScope
    ? ""
    : role === "manager"
      ? sessionDept
      : scope.filterDept;
  const team = allowScope ? scope.team : "";
  const broker = allowScope ? scope.broker : "";
  const cookieFind = scope.qFind;

  const findRef = useRef(cookieFind);
  const findInputRef = useRef<HTMLInputElement>(null);
  const [findDraft, setFindDraft] = useState(cookieFind);
  findRef.current = findDraft;

  const cached = peekFilterOptions();
  const [options, setOptions] = useState<FilterOptionsPayload>(
    cached ?? { departments: [], teams: [], brokers: [] },
  );
  const [loading, setLoading] = useState(allowScope && !cached);

  useEffect(() => {
    if (document.activeElement === findInputRef.current) return;
    setFindDraft(cookieFind);
  }, [cookieFind]);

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
    const current = readScopeCookieClient();
    const patch: ScopePatch = {};
    let dirty = false;

    if (role === "broker") {
      if (current.filterDept || current.team || current.broker) {
        patch.filterDept = null;
        patch.team = null;
        patch.broker = null;
        dirty = true;
      }
    } else if (role === "manager" && sessionDept) {
      if (current.filterDept !== sessionDept) {
        patch.filterDept = sessionDept;
        dirty = true;
      }
    }

    if (allowScope && scopedBrokers.length > 0) {
      const dept =
        role === "manager" && sessionDept
          ? sessionDept
          : current.filterDept;
      const tm = current.team;
      const br = current.broker;

      if (
        allowDeptPick &&
        dept &&
        !scopedBrokers.some((b) => b.departmentId === dept)
      ) {
        patch.filterDept = null;
        patch.team = null;
        patch.broker = null;
        dirty = true;
      } else if (
        tm &&
        !scopedBrokers.some(
          (b) => b.team === tm && (!dept || b.departmentId === dept),
        )
      ) {
        patch.team = null;
        patch.broker = null;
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
        patch.broker = null;
        dirty = true;
      }

      if (role === "manager" && sessionDept) {
        patch.filterDept = sessionDept;
      }
    }

    if (!dirty) return;
    setScope(applyScopePatch(current, patch));
    applyScope(patch);
  }, [role, sessionDept, allowScope, allowDeptPick, scopedBrokers, applyScope]);

  function patch(next: ScopePatch) {
    const merged: ScopePatch = {
      ...next,
      qFind:
        "qFind" in next
          ? next.qFind
          : findRef.current.trim() || null,
    };
    if (role === "manager" && sessionDept) merged.filterDept = sessionDept;
    if (role === "broker") {
      merged.filterDept = null;
      merged.team = null;
      merged.broker = null;
    }
    setScope(applyScopePatch(readScopeCookieClient(), merged));
    applyScope(merged);
  }

  useEffect(() => {
    const trimmed = findDraft.trim();
    if (trimmed === cookieFind) return;
    const timer = window.setTimeout(() => {
      patch({ qFind: trimmed || null });
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findDraft, cookieFind]);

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
    const next: ScopePatch = { filterDept: value };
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
    const next: ScopePatch = { team: value };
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
    const dept =
      (next.filterDept as string | null | undefined) ?? filterDept;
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
            dateFrom={
              filters.dateNarrowed
                ? filters.dateFrom
                : toLocalDate(new Date().toISOString())
            }
            dateTo={
              filters.dateNarrowed
                ? filters.dateTo
                : toLocalDate(new Date().toISOString())
            }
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
              if (trimmed === cookieFind) return;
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
            <button
              type="button"
              className="filters-clear"
              onClick={clearFilters}
            >
              Xóa lọc
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
