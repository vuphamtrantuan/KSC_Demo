export type FilterSelectOption = { value: string; label: string };

export type BrokerFilterOption = FilterSelectOption & {
  departmentId: string;
  team: string;
  pilot: boolean;
};

export type FilterOptionsPayload = {
  departments: FilterSelectOption[];
  teams: FilterSelectOption[];
  brokers: BrokerFilterOption[];
};

const EMPTY: FilterOptionsPayload = {
  departments: [],
  teams: [],
  brokers: [],
};

const CACHE_VER = 3; // bump when payload shape changes (e.g. broker.pilot)
let memory: FilterOptionsPayload | null = null;
let memoryVer = 0;
let inflight: Promise<FilterOptionsPayload> | null = null;

/** Drop the in-memory list so the next open refetches (after a reseed). */
export function invalidateFilterOptionsCache() {
  memory = null;
  memoryVer = 0;
}

function usable(data: FilterOptionsPayload | null | undefined): data is FilterOptionsPayload {
  return !!data && Array.isArray(data.brokers) && data.brokers.length > 0;
}

/**
 * Shared filter-options fetch — in-memory cache so FilterBar remounts don't flash empty.
 * An empty payload is not cached: a fetch during reset would otherwise stick until reload.
 */
export function getFilterOptionsCached(): Promise<FilterOptionsPayload> {
  if (memory && memoryVer === CACHE_VER && usable(memory)) {
    return Promise.resolve(memory);
  }
  memory = null;
  if (inflight) return inflight;

  inflight = fetch("/api/filter-options")
    .then(async (r) => {
      if (!r.ok) throw new Error("filter-options failed");
      const data = (await r.json()) as Partial<FilterOptionsPayload> | null;
      const payload: FilterOptionsPayload = {
        departments: Array.isArray(data?.departments) ? data.departments : [],
        teams: Array.isArray(data?.teams) ? data.teams : [],
        brokers: Array.isArray(data?.brokers) ? data.brokers : [],
      };
      if (!usable(payload)) return payload;
      memory = payload;
      memoryVer = CACHE_VER;
      return payload;
    })
    .catch(() => EMPTY)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function peekFilterOptions(): FilterOptionsPayload | null {
  return memory;
}
