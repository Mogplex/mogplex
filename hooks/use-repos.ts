"use client";
import useSWR from "swr";
import { useMemo } from "react";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import { useActiveTeamId } from "@/hooks/use-active-team";
import { fetchJsonArray } from "@/lib/client-fetch";
import { visibleScopedRepos } from "@/lib/repos-visibility";
import type { Repo } from "@/lib/types";

/** First element of every repos cache key (`[REPOS_URL, teamId]`). */
export const REPOS_URL = "/api/repos?show_hidden=true";

const fetcher = (url: string, activeTeamId: string | null) =>
  fetchJsonArray<Repo>(url, "Failed to load repos", {
    headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
  });

export function useRepos(
  options: {
    teamId?: string | null;
    showHidden?: boolean;
    enabled?: boolean;
  } = {}
) {
  const activeTeamId = useActiveTeamId();
  const teamId = options.teamId === undefined ? activeTeamId : options.teamId;
  // One full collection per scope; consumers choose their visible subset.
  const url = REPOS_URL;
  const { data, error, isLoading, mutate } = useSWR<Repo[], Error>(
    options.enabled === false ? null : [url, teamId],
    ([url, teamId]: [string, string | null]) => fetcher(url, teamId)
  );
  const repos = useMemo(
    () => visibleScopedRepos(data ?? [], options.showHidden),
    [data, options.showHidden]
  );
  return { repos, isLoading, error, mutate };
}
