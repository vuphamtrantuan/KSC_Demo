"use client";

import type { MouseEvent, ReactNode } from "react";
import { useSoftNavigate } from "./PendingNavigation";

/**
 * In-app link that uses the same soft-navigation + content skeleton as FilterBar.
 */
export function SoftLink({
  href,
  className,
  children,
  replace = false,
  "aria-label": ariaLabel,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  replace?: boolean;
  "aria-label"?: string;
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
  }

  return (
    <a
      href={href}
      className={className}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      {children}
    </a>
  );
}
