"use client";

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
  /** Sessions streaming in this tab; null while Control is not mounted. */
  runningSessions: number | null;
  realtime: RealtimeState | null;
};

export const useControlStatusStore = create<ControlStatusState>(() => ({
  repoFullName: null,
  branch: null,
  sandboxId: null,
  runningSessions: null,
  realtime: null,
}));
