"use client";

import { useEffect } from "react";

/**
 * Scroll to + briefly highlight a records table row matched by data-record-id.
 */
export function RecordsFocus({ focusId }: { focusId: string | null }) {
  useEffect(() => {
    if (!focusId) return;
    const el = Array.from(
      document.querySelectorAll<HTMLElement>("[data-record-id]"),
    ).find((node) => node.getAttribute("data-record-id") === focusId);
    if (!el) return;
    el.classList.add("rec-focus");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = window.setTimeout(() => el.classList.remove("rec-focus"), 3500);
    return () => window.clearTimeout(t);
  }, [focusId]);

  return null;
}
