/**
 * Default project icons: a repo with no saved icon gets its favicon resolved
 * once, the first time its mark renders, and the server stores the result so
 * the lookup never repeats. A cleared icon is never resolved again.
 *
 * Per repo:  unset ──ensure──▶ resolving ──ok──▶ stored
 *                                   └──error──▶ failed (dot; retried next session)
 *            cleared / stored: ensure does nothing.
 */

export type IconRepo = {
  id: string;
  icon_url?: string | null;
  icon_cleared?: boolean | null;
};

/** What the server stored; icon_url stays null if it was cleared meanwhile. */
export type ResolvedIcon = { icon_url: string | null; icon_cleared: boolean };

export type IconAutoResolveState = "unset" | "stored" | "cleared";
export type IconResolutionStatus = "idle" | "resolving" | "stored" | "failed";

export function iconAutoResolveState(repo: IconRepo): IconAutoResolveState {
  if (repo.icon_url) return "stored";
  if (repo.icon_cleared) return "cleared";
  return "unset";
}

export function createIconAutoResolver(deps: {
  /** Resolves and stores the favicon on the server. */
  request: (repoId: string) => Promise<ResolvedIcon | null>;
  /** Called once the server answered, to update cached repos. */
  onStored: (repoId: string, icon: ResolvedIcon) => void;
  /**
   * Repos whose lookup failed earlier in this browser session. Skipping them
   * keeps a GitHub outage or rate limit from costing one request per project
   * on every page load; a new session tries again.
   */
  failures?: {
    has: (repoId: string) => boolean;
    add: (repoId: string) => unknown;
  };
}) {
  const statuses = new Map<string, IconResolutionStatus>();

  const resolve = async (repoId: string) => {
    let icon: ResolvedIcon | null;
    try {
      icon = await deps.request(repoId);
    } catch {
      icon = null;
    }
    if (!icon) {
      statuses.set(repoId, "failed");
      deps.failures?.add(repoId);
      return;
    }
    statuses.set(repoId, "stored");
    deps.onStored(repoId, icon);
  };

  const ensure = (repo: IconRepo) => {
    if (iconAutoResolveState(repo) !== "unset") return;
    // One attempt per repo per page load: marks render in several places.
    if (statuses.has(repo.id)) return;
    if (deps.failures?.has(repo.id)) {
      statuses.set(repo.id, "failed");
      return;
    }
    statuses.set(repo.id, "resolving");
    void resolve(repo.id);
  };

  return {
    ensure,
    status: (repoId: string): IconResolutionStatus =>
      statuses.get(repoId) ?? "idle",
  };
}
