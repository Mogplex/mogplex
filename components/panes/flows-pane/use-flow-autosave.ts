"use client";

import { useEffect, useRef } from "react";
import {
  cloneFlowDraftSnapshot,
  serializePersistedFlowDraft,
  type FlowDraftSnapshot,
} from "@/lib/flows/editor";
import type { FlowSaveStatus } from "@/lib/flows/save-presentation";
import type { PersistFlowOptions } from "./types";

/**
 * Debounced autosave for the flow editor. An edit still inside the debounce
 * window when the pane unmounts (for example, switching Automations tabs) is
 * saved at once instead of being dropped.
 */
export function useFlowAutosave({
  hasFlow,
  draft,
  dirty,
  saving,
  publishing,
  delayMs,
  persistFlow,
  autosaveTimeoutRef,
  autosaveAttemptSignatureRef,
  setSaveStatus,
}: {
  hasFlow: boolean;
  draft: FlowDraftSnapshot | null;
  dirty: boolean;
  saving: boolean;
  publishing: boolean;
  delayMs: number;
  persistFlow: (options?: PersistFlowOptions) => Promise<boolean>;
  autosaveTimeoutRef: React.MutableRefObject<ReturnType<
    typeof setTimeout
  > | null>;
  autosaveAttemptSignatureRef: React.MutableRefObject<string | null>;
  setSaveStatus: (status: FlowSaveStatus) => void;
}) {
  const pendingSnapshotRef = useRef<FlowDraftSnapshot | null>(null);
  const persistFlowRef = useRef(persistFlow);
  useEffect(() => {
    persistFlowRef.current = persistFlow;
  }, [persistFlow]);

  // Declared before the scheduling effect: on unmount React runs effect
  // cleanups in declaration order, so this sees the pending snapshot before
  // the scheduling effect's cleanup clears it.
  useEffect(
    () => () => {
      const snapshot = pendingSnapshotRef.current;
      if (!snapshot) return;
      pendingSnapshotRef.current = null;
      void persistFlowRef.current({
        reason: "autosave",
        silentSuccess: true,
        snapshot,
      });
    },
    []
  );

  useEffect(() => {
    if (!hasFlow || !draft || !dirty || saving || publishing) return;
    const snapshot = cloneFlowDraftSnapshot(draft);
    const sig = serializePersistedFlowDraft(snapshot);
    if (autosaveAttemptSignatureRef.current === sig) return;
    setSaveStatus("pending");
    if (autosaveTimeoutRef.current) clearTimeout(autosaveTimeoutRef.current);
    pendingSnapshotRef.current = snapshot;
    autosaveTimeoutRef.current = setTimeout(() => {
      autosaveTimeoutRef.current = null;
      pendingSnapshotRef.current = null;
      void persistFlow({ reason: "autosave", silentSuccess: true, snapshot });
    }, delayMs);
    return () => {
      pendingSnapshotRef.current = null;
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
    };
  }, [
    autosaveAttemptSignatureRef,
    autosaveTimeoutRef,
    delayMs,
    dirty,
    draft,
    hasFlow,
    persistFlow,
    publishing,
    saving,
    setSaveStatus,
  ]);
}
