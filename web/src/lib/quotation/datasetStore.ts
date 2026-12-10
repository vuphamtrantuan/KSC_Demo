"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_DATASET } from "./defaultDataset";
import type { QuotationDataset } from "./types";

/**
 * Browser-local store for the quotation dataset (price list + policies).
 * Edits and Excel imports persist in localStorage so a reload keeps them;
 * the server snapshot is always the bundled default (hydration-safe).
 */
const STORAGE_KEY = "ksc.quotation.dataset.v1";

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedValue: QuotationDataset = DEFAULT_DATASET;

function isDataset(v: unknown): v is QuotationDataset {
  const d = v as QuotationDataset | null;
  return (
    !!d &&
    Array.isArray(d.units) &&
    Array.isArray(d.methods) &&
    Array.isArray(d.schedule) &&
    typeof d.defaultQuoteDate === "string"
  );
}

/** Parse once per distinct raw string so the snapshot reference stays stable. */
function readSnapshot(): QuotationDataset {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  let parsed: unknown = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  cachedValue = isDataset(parsed) ? parsed : DEFAULT_DATASET;
  return cachedValue;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function emit() {
  listeners.forEach((l) => l());
}

/** Persist a new dataset and notify subscribers. */
export function saveDataset(next: QuotationDataset): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  emit();
}

/** Drop local edits and return to the bundled Excel data. */
export function resetDataset(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  emit();
}

/**
 * Current dataset plus whether it differs from the bundled default.
 */
export function useQuotationDataset(): {
  dataset: QuotationDataset;
  customized: boolean;
} {
  const dataset = useSyncExternalStore(
    subscribe,
    readSnapshot,
    () => DEFAULT_DATASET,
  );
  return { dataset, customized: dataset !== DEFAULT_DATASET };
}
