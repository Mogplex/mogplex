"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import type { UIMessage } from "ai";
import { ClientFetchError, mutateJson } from "@/lib/client-fetch";
import {
  isControlSessionMode,
  parseSessionPlan,
  resolveDisplayedPlan,
  type ControlSessionMode,
  type PlanStepInput,
  type ControlSessionPlanState,
  type SessionPlan,
} from "@/lib/control/session-plan";
import { canApprovePlan } from "./plan-timeline";
import { usePlanDraft } from "./use-plan-draft";

export const PLAN_APPROVED_INSTRUCTION = "Plan approved. Proceed.";

const PLAN_URL = "/api/control/plan";

function readState(value: unknown): ControlSessionPlanState {
  const record =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    mode: isControlSessionMode(record.mode) ? record.mode : "run",
    plan: parseSessionPlan(record.plan),
  };
}

async function fetchPlanState(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load the session plan.");
  return readState(await response.json());
}

/**
 * The route's own reason for a rejected edit (an overlong step, nothing to
 * approve) tells the operator what to change; anything else keeps the
 * generic sentence.
 */
export function planUpdateError(error: unknown, fallback: string) {
  if (!(error instanceof ClientFetchError)) return fallback;
  return error.status === 400 || error.status === 409
    ? error.message
    : fallback;
}

async function putPlanState(body: Record<string, unknown>) {
  return readState(
    await mutateJson(PLAN_URL, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

/** Whether the saved mode is known yet; until then nothing claims a mode. */
export type ControlSessionPlanStatus = "loading" | "ready" | "error";

export type ControlSessionPlanController = {
  mode: ControlSessionMode;
  status: ControlSessionPlanStatus;
  /** Rereads the saved mode and plan after a failed load. */
  retry: () => void;
  plan: SessionPlan | null;
  /** True when the operator may edit: a saved session and no turn running. */
  editable: boolean;
  /** The operator's unsaved edits; approval waits until they are closed. */
  draft: ReturnType<typeof usePlanDraft>;
  /** Plan mode, a saved plan, no open draft, turn, or save: Approve may show. */
  canApprove: boolean;
  saving: boolean;
  error: string | null;
  setMode: (mode: ControlSessionMode) => Promise<boolean>;
  saveSteps: (steps: PlanStepInput[]) => Promise<boolean>;
  approve: () => Promise<boolean>;
};

/**
 * Plan/Build mode and the session plan. The saved copy comes from the session
 * row; agent updates streamed in this turn's plan_mission results show at
 * once, and the saved copy is reread when the turn ends.
 */
export function useControlSessionPlan({
  sessionId,
  messages,
  pending,
  send,
}: {
  sessionId: string | null;
  messages: UIMessage[];
  pending: boolean;
  /** Sends through the composer's path without closing the Plan panel. */
  send: (text: string) => Promise<boolean>;
}): ControlSessionPlanController {
  const key = sessionId
    ? `${PLAN_URL}?sessionId=${encodeURIComponent(sessionId)}`
    : null;
  // A failed read stays visible on the chip, which retries on request.
  const {
    data,
    error: loadError,
    mutate,
  } = useSWR(key, fetchPlanState, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasPending = useRef(pending);
  const draft = usePlanDraft();
  const cancelDraft = draft.cancel;

  useEffect(() => {
    if (wasPending.current && !pending) void mutate();
    wasPending.current = pending;
  }, [mutate, pending]);

  useEffect(() => {
    setError(null);
    cancelDraft();
  }, [cancelDraft, sessionId]);

  const storedPlan = data?.plan ?? null;
  const plan = useMemo(
    () => resolveDisplayedPlan(storedPlan, messages),
    [messages, storedPlan]
  );

  const update = useCallback(
    async (
      body: Record<string, unknown>,
      optimistic: ControlSessionPlanState | undefined,
      failure: string
    ) => {
      if (!sessionId) return false;
      setSaving(true);
      setError(null);
      try {
        await mutate(putPlanState({ sessionId, ...body }), {
          optimisticData: optimistic,
          rollbackOnError: true,
          revalidate: false,
        });
        return true;
      } catch (caught) {
        setError(planUpdateError(caught, failure));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [mutate, sessionId]
  );

  const setMode = useCallback(
    (mode: ControlSessionMode) =>
      update(
        { mode },
        data ? { ...data, mode } : undefined,
        "Could not change the session mode. Try again."
      ),
    [data, update]
  );

  const saveSteps = useCallback(
    (steps: PlanStepInput[]) =>
      update(
        { steps },
        undefined,
        "Could not save your plan edits. Try again."
      ),
    [update]
  );

  const approve = useCallback(async () => {
    // Approval uses the saved steps; stale edits must not be saved after it.
    cancelDraft();
    const approved = await update(
      { approve: true },
      data ? { ...data, mode: "run" } : undefined,
      "Could not approve the plan. Try again."
    );
    if (approved) void send(PLAN_APPROVED_INSTRUCTION);
    return approved;
  }, [cancelDraft, data, send, update]);

  const status: ControlSessionPlanStatus =
    !sessionId || data ? "ready" : loadError ? "error" : "loading";
  const retry = useCallback(() => void mutate(), [mutate]);
  const mode = data?.mode ?? "run";

  return {
    mode,
    status,
    retry,
    plan,
    editable: Boolean(sessionId) && !pending && status === "ready",
    draft,
    canApprove: canApprovePlan({
      status,
      mode,
      plan,
      drafting: draft.draft !== null,
      pending,
      saving,
    }),
    saving,
    error,
    setMode,
    saveSteps,
    approve,
  };
}
