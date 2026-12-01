"use client";

import useSWR from "swr";
import { useCallback } from "react";
import { fetchJsonObject } from "@/lib/client-fetch";
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh";
import type { ParallelGroupSummary } from "@/lib/control/parallel-runs";

const SPECS = ["control_sessions", "ai_calls"].map((table) => ({
  table,
  filter: "user_id=eq.$USER_ID",
}));

/**
 * One request per group for every lane's summary. While `live` is set (the
 * compare view is open), session and call changes refresh it.
 */
export function useParallelGroup(groupId: string | null, live = false) {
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
  const refresh = useCallback(() => {
    void mutate();
  }, [mutate]);
  useRealtimeRouteRefresh({
    channelName: `control-parallel-${groupId ?? "none"}`,
    specs: SPECS,
    enabled: Boolean(groupId) && live,
    onInvalidate: refresh,
  });
  return { ...swr, refresh };
}
