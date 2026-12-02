"use client";

import { useEffect } from "react";
import { mutate } from "swr";
import { useActiveTeamId } from "@/hooks/use-active-team";
import { REPOS_URL } from "@/hooks/use-repos";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import {
  createIconAutoResolver,
  type ResolvedIcon,
} from "@/lib/projects/icon-auto-resolve";
import type { Repo } from "@/lib/types";

function isResolvedIcon(value: unknown): value is ResolvedIcon {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const icon = value as Record<string, unknown>;
  return (
    (icon.icon_url === null || typeof icon.icon_url === "string") &&
    typeof icon.icon_cleared === "boolean"
  );
}

// Requests carry the team scope of the mark that asked last; repo ids are
// unique, so a mark in one scope never resolves another scope's repo.
let requestTeamId: string | null = null;

const FAILURES_KEY = "mogplex.projectIcon.failed";

/** Failed lookups for this browser session; storage errors just disable it. */
const sessionFailures = {
  read(): string[] {
    try {
      const parsed: unknown = JSON.parse(
        window.sessionStorage.getItem(FAILURES_KEY) ?? "[]"
      );
      return Array.isArray(parsed)
        ? parsed.filter((id) => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  },
  has(repoId: string) {
    return sessionFailures.read().includes(repoId);
  },
  add(repoId: string) {
    try {
      const ids = new Set(sessionFailures.read()).add(repoId);
      window.sessionStorage.setItem(FAILURES_KEY, JSON.stringify([...ids]));
    } catch {
      // Private mode or blocked storage: fall back to once per page load.
    }
  },
};

// One resolver per page load, shared by every mark of the same repo.
const resolver = createIconAutoResolver({
  failures: sessionFailures,
  request: async (repoId) => {
    const res = await fetch(`/api/repos/${repoId}/favicon`, {
      method: "POST",
      headers: getActiveTeamRequestHeaders(undefined, requestTeamId),
    });
    if (!res.ok) return null;
    const data: unknown = await res.json().catch(() => null);
    return isResolvedIcon(data) ? data : null;
  },
  onStored: (repoId, icon) => {
    void mutate<Repo[]>(
      (key) => Array.isArray(key) && key[0] === REPOS_URL,
      (current) =>
        current?.map((repo) =>
          repo.id === repoId ? { ...repo, ...icon } : repo
        ),
      { revalidate: false }
    );
  },
});

/**
 * Resolves a repo's favicon the first time its mark renders, when it has no
 * saved icon and was never cleared. The stored icon lands in the shared
 * repos cache, so every mark of that repo updates at once.
 */
export function useProjectIcon(repo: Repo | null | undefined) {
  const activeTeamId = useActiveTeamId();
  const id = repo?.id;
  const iconUrl = repo?.icon_url;
  const iconCleared = repo?.icon_cleared;

  useEffect(() => {
    if (!id) return;
    requestTeamId = activeTeamId;
    resolver.ensure({ id, icon_url: iconUrl, icon_cleared: iconCleared });
  }, [activeTeamId, iconCleared, iconUrl, id]);
}
