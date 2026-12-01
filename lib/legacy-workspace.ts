import {
  type RouteSearchParams,
  toUrlSearchParams,
} from "@/lib/route-search-params";
import { scopedHref } from "@/lib/scoped-href";

const ENABLED_VALUES = new Set(["1", "true", "yes", "on"]);

/**
 * The multi-pane repository workspace at `/projects/workspace` predates
 * Command Center. It is served only when `MOGPLEX_LEGACY_WORKSPACE=on`;
 * otherwise the route redirects to Command Center.
 */
export function isLegacyWorkspaceEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return ENABLED_VALUES.has(
    (env.MOGPLEX_LEGACY_WORKSPACE ?? "").trim().toLowerCase()
  );
}

/** Parameters Command Center resolves on entry: a repository or a run. */
const CARRIED_PARAMS = ["repo", "run"] as const;

/** Command Center URL for a legacy workspace link, keeping `?repo=` and `?run=`. */
export function buildLegacyWorkspaceRedirect(
  scope: string,
  searchParams: RouteSearchParams = {}
): string {
  const source = toUrlSearchParams(searchParams);
  const query = new URLSearchParams();
  for (const key of CARRIED_PARAMS) {
    const value = source.get(key);
    if (value) query.set(key, value);
  }
  const serialized = query.toString();
  const href = scopedHref(scope, "/control");
  return serialized ? `${href}?${serialized}` : href;
}
