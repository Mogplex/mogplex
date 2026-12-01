"use client";

import { useEffect } from "react";
import { create } from "zustand";
import type { RealtimeState } from "@/lib/status-bar";

/**
 * Operational state Command Center publishes for the app status bar, which
 * renders outside Control's component tree. Each publisher owns its fields and
 * resets them when it unmounts, so nothing stale survives leaving Control.
 */
export type ControlStatusState = {
  repoFullName: string | null;
  branch: string | null;
  sandboxId: string | null;
  /**
   * Sessions whose replies are streaming in this browser tab. This is
   * tab-local client state, not the server's view of running sessions; the
   * status bar labels it "in this tab". Null while Control is not mounted.
   */
  runningSessions: number | null;
  realtime: RealtimeState | null;
};

export type ControlStatusContext = Pick<
  ControlStatusState,
  "repoFullName" | "branch" | "sandboxId"
>;

const EMPTY_CONTEXT: ControlStatusContext = {
  repoFullName: null,
  branch: null,
  sandboxId: null,
};

export const useControlStatusStore = create<ControlStatusState>(() => ({
  ...EMPTY_CONTEXT,
  runningSessions: null,
  realtime: null,
}));

/** Publishes the selected session's repository, branch, and sandbox. */
export function usePublishControlContext({
  repoFullName,
  branch,
  sandboxId,
}: ControlStatusContext) {
  useEffect(() => {
    useControlStatusStore.setState({ repoFullName, branch, sandboxId });
  }, [repoFullName, branch, sandboxId]);
  useEffect(() => () => useControlStatusStore.setState(EMPTY_CONTEXT), []);
}

/**
 * Publishes how many sessions stream in this tab. Unmounting clears the count
 * and the realtime state, which share Control's chat lifetime.
 */
export function usePublishControlActivity(runningSessions: number) {
  useEffect(() => {
    useControlStatusStore.setState({ runningSessions });
  }, [runningSessions]);
  useEffect(
    () => () =>
      useControlStatusStore.setState({ runningSessions: null, realtime: null }),
    []
  );
}

/** Records Control's realtime subscription state for the status bar. */
export function publishControlRealtime(realtime: RealtimeState) {
  useControlStatusStore.setState({ realtime });
}
