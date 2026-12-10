"use client";

import type { MouseEvent, ReactNode } from "react";
import { useSoftNavigate } from "./PendingNavigation";

/**
 * In-app link: path-only navigation. Legacy query on href is absorbed into
 * avi_scope before soft-nav / refresh (same skeleton UX as FilterBar).
 * Cross-path navigation resets filters and closes the assistant (via provider).
 */
export function SoftLink({
  href,
  className,
  children,
  replace = false,
  "aria-label": ariaLabel,
  "aria-current": ariaCurrent,
  role,
  onNavigate,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  replace?: boolean;
  "aria-label"?: string;
  "aria-current"?: "page" | undefined;
  role?: string;
  /** Extra click side-effect after navigation is scheduled (e.g. close menu). */
  onNavigate?: () => void;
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
    navigate(href, replace ? "replace" : "push");
    onNavigate?.();
  }

  // Visible href stays path-only so users never copy filter/identity query.
  const cleanHref = href.split("?")[0] || href;

  return (
    <a
      href={cleanHref}
      className={className}
      aria-label={ariaLabel}
      aria-current={ariaCurrent}
      role={role}
      onClick={onClick}
    >
      {children}
    </a>
  );
}
