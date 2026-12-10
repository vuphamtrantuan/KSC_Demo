"use client";

import type { MouseEvent, ReactNode } from "react";
import {
  readScopeCookieClient,
  writeScopeCookieClient,
  type ScopeState,
} from "@/lib/scopeCookie";
import { useSoftNavigate } from "./PendingNavigation";

type ScopePatch = Partial<
  Pick<
    ScopeState,
    "filterDept" | "team" | "broker" | "pilot" | "dateFrom" | "dateTo"
  >
>;

/**
 * Navigate with session URL + write scope into cookie (soft-nav + skeleton).
 */
export function ScopeLink({
  href,
  scope,
  className,
  children,
}: {
  href: string;
  scope?: ScopePatch;
  className?: string;
  children: ReactNode;
}) {
  const { navigate } = useSoftNavigate();

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    if (scope) {
      const current = readScopeCookieClient();
      writeScopeCookieClient({
        ...current,
        filterDept:
          scope.filterDept !== undefined
            ? scope.filterDept
            : current.filterDept,
        team: scope.team !== undefined ? scope.team : current.team,
        broker: scope.broker !== undefined ? scope.broker : current.broker,
        pilot: scope.pilot !== undefined ? scope.pilot : current.pilot,
        dateFrom:
          scope.dateFrom !== undefined ? scope.dateFrom : current.dateFrom,
        dateTo: scope.dateTo !== undefined ? scope.dateTo : current.dateTo,
      });
    }
    navigate(href);
  }

  return (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
