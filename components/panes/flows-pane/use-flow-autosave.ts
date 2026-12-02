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
 * Debounced autosave for the flow editor. When the pane unmounts (for example,
 * switching Automations tabs) with a dirty draft that no save has attempted
 * yet, it is saved at once instead of being dropped: whether the edit was
 * still inside the debounce window or typed while an earlier save was in
 * flight. A flush that follows an in-flight autosave waits for it, so the
 * newer draft is written last.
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
  const latestRef = useRef({ hasFlow, draft, dirty, persistFlow });
  const inFlightRef = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    latestRef.current = { hasFlow, draft, dirty, persistFlow };
  }, [dirty, draft, hasFlow, persistFlow]);

  useEffect(
    () => () => {
      const latest = latestRef.current;
      if (!latest.hasFlow || !latest.dirty || !latest.draft) return;
      const snapshot = cloneFlowDraftSnapshot(latest.draft);
      // Already saved, saving, or failed with this exact content.
      if (
        autosaveAttemptSignatureRef.current ===
        serializePersistedFlowDraft(snapshot)
      )
        return;
      const save = () =>
        void latest.persistFlow({
          reason: "autosave",
          silentSuccess: true,
          snapshot,
        });
      // A manual save or publish in flight is not awaited here; its own
      // status already told the operator it was saving.
      if (inFlightRef.current) void inFlightRef.current.finally(save);
      else save();
    },
    [autosaveAttemptSignatureRef]
  );

  useEffect(() => {
    if (!hasFlow || !draft || !dirty || saving || publishing) return;
    const snapshot = cloneFlowDraftSnapshot(draft);
    const sig = serializePersistedFlowDraft(snapshot);
    if (autosaveAttemptSignatureRef.current === sig) return;
    setSaveStatus("pending");
    if (autosaveTimeoutRef.current) clearTimeout(autosaveTimeoutRef.current);
    autosaveTimeoutRef.current = setTimeout(() => {
      autosaveTimeoutRef.current = null;
      const request = persistFlow({
        reason: "autosave",
        silentSuccess: true,
        snapshot,
      });
      inFlightRef.current = request;
      void request.finally(() => {
        if (inFlightRef.current === request) inFlightRef.current = null;
      });
    }, delayMs);
    return () => {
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
