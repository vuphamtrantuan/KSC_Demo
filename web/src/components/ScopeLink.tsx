"use client";

import type { MouseEvent, ReactNode } from "react";
import type { ScopePatch } from "@/lib/scopeCookie";
import { useSoftNavigate } from "./PendingNavigation";

/**
 * Navigate to a path and optionally patch avi_scope (soft-nav + skeleton).
 * Address bar stays path-only. Cross-path nav resets filters first; `scope`
 * is applied after that reset.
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
  const path = href.split("?")[0] || href;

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
    navigate(path, { scope });
  }

  return (
    <a href={path} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
