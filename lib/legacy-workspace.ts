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

/**
 * Parameters Command Center resolves on entry: a repository or a run, and the
 * sandbox to select for that repository's session.
 */
const CARRIED_PARAMS = ["repo", "run", "sandbox"] as const;

/** Command Center's view for a sandbox link that asked for its health. */
export const SANDBOX_HEALTH_VIEW = "health";

/**
 * Command Center URL for a legacy workspace link. Keeps `?repo=`, `?run=`,
 * `?sandbox=`, and the health view; pane-only parameters are dropped.
 */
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
  if (query.has("sandbox") && source.get("view") === SANDBOX_HEALTH_VIEW) {
    query.set("view", SANDBOX_HEALTH_VIEW);
  }
  const serialized = query.toString();
  const href = scopedHref(scope, "/control");
  return serialized ? `${href}?${serialized}` : href;
}

/**
 * Where a "open this repository / sandbox" action goes. With the legacy
 * workspace on, its bare route: the workspace reads the pinned session the
 * caller opened in client state. Otherwise Command Center, with the sandbox
 * and health view in the query for it to select.
 */
export function buildRepoWorkspaceHref(
  scope: string,
  target: { repoId: string; sandboxId?: string | null; health?: boolean },
  legacyWorkspace: boolean
): string {
  if (legacyWorkspace) return scopedHref(scope, "/projects/workspace");
  const query = new URLSearchParams({ repo: target.repoId });
  if (target.sandboxId) {
    query.set("sandbox", target.sandboxId);
    if (target.health) query.set("view", SANDBOX_HEALTH_VIEW);
  }
  return scopedHref(scope, `/control?${query.toString()}`);
}
