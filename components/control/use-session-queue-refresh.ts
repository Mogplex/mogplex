"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh";

const QUEUE_EVENTS = [
  { table: "ai_calls", filter: "user_id=eq.$USER_ID" },
  { table: "external_agent_runs", filter: "user_id=eq.$USER_ID" },
];
// Queue state is advisory, and these tables change on most steps of a live
// turn. Table events carry no row id, so they cannot be narrowed to the
// listed sessions; one trailing read per window bounds the cost instead.
// Turn ends and renames still refresh at once through control_sessions.
const QUEUE_REFRESH_DELAY_MS = 5000;

/**
 * Turn, approval, and run changes move a session's queue state without
 * touching control_sessions. Rereads the list at most once per window while
 * they keep changing.
 */
export function useSessionQueueRefresh(refreshList: () => Promise<void>) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = useCallback(() => {
    if (timerRef.current) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void refreshList();
    }, QUEUE_REFRESH_DELAY_MS);
  }, [refreshList]);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );
  useRealtimeRouteRefresh({
    channelName: "control-session-queue",
    specs: QUEUE_EVENTS,
    onInvalidate: schedule,
  });
}
