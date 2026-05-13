// Persisted filter state for the discovery deck (SCR-13). Store the *applied*
// filter so it survives navigation; the drawer holds its own draft state.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { AGE_BUCKETS, LOOKING_FOR_GENDERS } from "@/lib/profile/schemas";

export type AgeBucket = (typeof AGE_BUCKETS)[number];
export type LookingForGender = (typeof LOOKING_FOR_GENDERS)[number];

export interface DiscoveryFilter {
  gender?: LookingForGender;
  ageMin?: AgeBucket;
  ageMax?: AgeBucket;
}

interface DiscoveryFilterState {
  filter: DiscoveryFilter;
  setFilter: (next: DiscoveryFilter) => void;
  clear: () => void;
}

export const useDiscoveryFilterStore = create<DiscoveryFilterState>()(
  persist(
    (set) => ({
      filter: {},
      setFilter: (next) => set({ filter: next }),
      clear: () => set({ filter: {} }),
    }),
    { name: "pld_discovery_filter" },
  ),
);

/** Map the in-memory filter to the matching-svc query string keys. */
export function toQueryParams(filter: DiscoveryFilter): Record<string, string> {
  const out: Record<string, string> = {};
  if (filter.gender) out.gender = filter.gender;
  if (filter.ageMin) out.age_min = filter.ageMin;
  if (filter.ageMax) out.age_max = filter.ageMax;
  return out;
}
