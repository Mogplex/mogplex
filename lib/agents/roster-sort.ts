import type { AgentCategory } from "./templates/types";
import type { AgentUsageMap } from "./usage";

export type RosterSort = "last-run" | "name";

export const ROSTER_SORT_OPTIONS: { value: RosterSort; label: string }[] = [
  { value: "last-run", label: "Last run" },
  { value: "name", label: "Name" },
];

export function isRosterSort(value: string): value is RosterSort {
  return ROSTER_SORT_OPTIONS.some((option) => option.value === value);
}

/**
 * The board's category order: review and quality first, then the stack areas.
 * Keyed by every built-in category, so a new one without a place here fails
 * to compile instead of quietly sorting last.
 */
const BUILT_IN_CATEGORY_RANK = {
  "code-review": 0,
  "code-quality": 1,
  nextjs: 2,
  performance: 3,
  api: 4,
  security: 5,
  data: 6,
  frontend: 7,
  seo: 8,
} satisfies Record<AgentCategory, number>;

const CATEGORY_RANKS = new Map<string, number>(
  Object.entries(BUILT_IN_CATEGORY_RANK)
);

/** Where a category sorts among the chips; custom categories follow the built-ins. */
export function builtInCategoryRank(slug: string) {
  return CATEGORY_RANKS.get(slug) ?? CATEGORY_RANKS.size;
}

const lastRunTime = (usage: AgentUsageMap, id: string) => {
  const at = usage[id]?.lastRunAt;
  const time = at ? Date.parse(at) : Number.NaN;
  return Number.isNaN(time) ? null : time;
};

/**
 * Agents in roster order. "last-run" puts the most recently run first and
 * agents that never ran after them, in their original order; "name" sorts
 * by name. The input is not mutated.
 */
export function sortRosterAgents<T extends { id: string; name: string }>(
  agents: T[],
  sort: RosterSort,
  usage: AgentUsageMap
): T[] {
  if (sort === "name") {
    return [...agents].sort((a, b) => a.name.localeCompare(b.name));
  }
  return [...agents].sort((a, b) => {
    const aTime = lastRunTime(usage, a.id);
    const bTime = lastRunTime(usage, b.id);
    if (aTime === bTime) return 0;
    if (aTime === null) return 1;
    if (bTime === null) return -1;
    return bTime - aTime;
  });
}
