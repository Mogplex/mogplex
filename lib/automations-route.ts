import {
  type RouteSearchParams,
  toUrlSearchParams,
} from "@/lib/route-search-params";
import { scopedHref } from "@/lib/scoped-href";

export type { RouteSearchParams } from "@/lib/route-search-params";

/** Sections of the Automations page, selected with `?view=`. */
export const AUTOMATIONS_VIEWS = ["flows", "triggers", "assignments"] as const;

export type AutomationsView = (typeof AUTOMATIONS_VIEWS)[number];

const VIEW_SET: ReadonlySet<string> = new Set(AUTOMATIONS_VIEWS);

function isAutomationsView(value: string): value is AutomationsView {
  return VIEW_SET.has(value);
}

/** Reads `?view=`; anything unknown falls back to the flows view. */
export function parseAutomationsView(
  value: string | string[] | null | undefined
): AutomationsView {
  const first = Array.isArray(value) ? value[0] : value;
  return first && isAutomationsView(first) ? first : "flows";
}

/**
 * The scoped Automations URL for a view. Legacy routes pass their own query so
 * deep links (`?flow=`, `?tab=runs`) survive the redirect. The flows view is
 * the default, so it never adds `view=`.
 */
export function buildAutomationsHref(
  scope: string,
  searchParams: RouteSearchParams = {},
  view: AutomationsView = "flows"
): string {
  const query = toUrlSearchParams(searchParams);
  if (view !== "flows") query.set("view", view);
  const serialized = query.toString();
  const href = scopedHref(scope, "/automations");
  return serialized ? `${href}?${serialized}` : href;
}
