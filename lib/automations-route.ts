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
 * The scoped Automations URL for a view. Legacy routes and the section tabs
 * pass the current query so deep links (`?flow=`, `?tab=runs`,
 * `?installation=`) survive. The `view` argument always replaces any incoming
 * `view`, and the flows view is the default, so it never adds one.
 */
export function buildAutomationsHref(
  scope: string,
  searchParams: RouteSearchParams | URLSearchParams = {},
  view: AutomationsView = "flows"
): string {
  const query =
    searchParams instanceof URLSearchParams
      ? new URLSearchParams(searchParams)
      : toUrlSearchParams(searchParams);
  query.delete("view");
  if (view !== "flows") query.set("view", view);
  const serialized = query.toString();
  const href = scopedHref(scope, "/automations");
  return serialized ? `${href}?${serialized}` : href;
}

/**
 * The editor URL for one automation. `?tab=runs` opens it on its runs view.
 */
export function buildAutomationEditorHref(
  scope: string,
  flowId: string,
  options: { tab?: "runs" } = {}
): string {
  const href = scopedHref(scope, `/automations/${encodeURIComponent(flowId)}`);
  return options.tab === "runs" ? `${href}?tab=runs` : href;
}

/**
 * The editor replaying one run, `/[scope]/automations/[flowId]/runs/[runId]`.
 * A run link lands here and opens the canvas in that run's state.
 */
export function buildAutomationRunHref(
  scope: string,
  flowId: string,
  runId: string
): string {
  return scopedHref(
    scope,
    `/automations/${encodeURIComponent(flowId)}/runs/${encodeURIComponent(runId)}`
  );
}

const AUTOMATION_RUN_PATH = /\/automations\/[^/]+\/runs\/([^/?#]+)/;

/** The run a replay URL names, or null outside one. */
export function readAutomationRunId(pathname: string): string | null {
  const match = AUTOMATION_RUN_PATH.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * True inside one automation, `/[scope]/automations/[flowId]` and any page
 * nested under it; false on the list.
 */
export function isAutomationEditorPath(pathname: string, scope: string) {
  if (!scope) return false;
  const prefix = `${scopedHref(scope, "/automations")}/`;
  return pathname.startsWith(prefix) && pathname.length > prefix.length;
}
