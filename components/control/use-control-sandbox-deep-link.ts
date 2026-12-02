"use client";

import { useEffect, useRef } from "react";
import type { SandboxRecord } from "@/lib/types";

/** A `?sandbox=` entry link: the sandbox to select and what to show for it. */
export type ControlSandboxTarget = { id: string; view: "health" | "preview" };

/**
 * Apply a sandbox entry link once the linked session and its sandboxes have
 * loaded: select the sandbox for the session, then open the Sandboxes panel
 * on its card (health) or its preview. Runs once per mount so later choices
 * in the session are never overridden.
 */
export function useControlSandboxDeepLink({
  target,
  sessionId,
  sandboxes,
  selectSandbox,
  showSandboxHealth,
  openPreview,
}: {
  target: ControlSandboxTarget | undefined;
  sessionId: string | null;
  sandboxes: SandboxRecord[];
  selectSandbox: (id: string) => void;
  showSandboxHealth: (id: string) => void;
  openPreview: () => void;
}) {
  const appliedRef = useRef(false);
  useEffect(() => {
    if (appliedRef.current || !target || !sessionId) return;
    if (!sandboxes.some((sandbox) => sandbox.id === target.id)) return;
    appliedRef.current = true;
    selectSandbox(target.id);
    if (target.view === "health") showSandboxHealth(target.id);
    else openPreview();
  }, [
    openPreview,
    sandboxes,
    selectSandbox,
    sessionId,
    showSandboxHealth,
    target,
  ]);
}
