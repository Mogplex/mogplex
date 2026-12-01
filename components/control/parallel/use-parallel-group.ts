"use client";

import useSWR from "swr";
import { useEffect, useRef } from "react";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { ParallelGroupSummary } from "@/lib/control/parallel-summary";
import type { ControlSessionSummary } from "@/lib/control/session-types";

/**
 * Revision of a group's listed lanes: changes only when one of this group's
 * sessions changes (added, updated, or moved to another work-queue state).
 * The session list already refreshes these rows on realtime events, so the
 * compare data follows them without its own subscription.
 */
export function laneRevision(
  sessions: readonly ControlSessionSummary[],
  groupId: string | null
): string {
  if (!groupId) return "";
  return sessions
    .filter((session) => session.parallel_group_id === groupId)
    .map(
      (session) =>
        `${session.id}:${session.updated_at}:${session.queue?.status ?? ""}`
    )
    .sort()
    .join("|");
}

/** One request per group for every lane's summary. */
export function useParallelGroup(groupId: string | null, revision: string) {
  const swr = useSWR<ParallelGroupSummary>(
    groupId ? `/api/control/parallel/${encodeURIComponent(groupId)}` : null,
    (url: string) =>
      fetchJsonObject<ParallelGroupSummary>(
        url,
        "Could not load these sessions. Try again."
      ),
    { revalidateOnFocus: false }
  );
  const { mutate } = swr;
  const seen = useRef(revision);
  useEffect(() => {
    if (seen.current === revision) return;
    seen.current = revision;
    void mutate();
  }, [revision, mutate]);
  return swr;
}
