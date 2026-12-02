import { getJobRunRuntimeProvider } from "@/lib/job-run-runtime";
import { runtimeCompletion } from "@/lib/mogplex-api/run-runtime";
import { isTriggerRuntimeConfigured } from "@/lib/runtime-providers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type {
  JobRunControlRow,
  ReconcileJobRunResult,
} from "./job-run-cancel-types";
import {
  cancelPendingFlowWaits,
  cancelRunningFlowNodeRuns,
  releaseQueuedJobsAfterTerminalRun,
} from "./job-run-cancel-child-ops";
import {
  logJobRunControlEvent,
  resolveJobRunControlUserIdSafely,
} from "./job-run-cancel-logging";

export const RECONCILED_RUNTIME_ENDED = "RECONCILED_RUNTIME_ENDED";

type TriggerRunSnapshot = { id: string; status: string };

export type RuntimeReconcileDeps = {
  /** Reads a Trigger run; null when Trigger is not configured here. */
  retrieveRun: (runId: string) => Promise<TriggerRunSnapshot | null>;
};

export const defaultRuntimeReconcileDeps: RuntimeReconcileDeps = {
  retrieveRun: async (runId) => {
    if (!isTriggerRuntimeConfigured()) return null;
    const { runs } = await import("@trigger.dev/sdk/v3");
    return runs.retrieve(runId);
  },
};

/**
 * The Trigger run id to check for a running job run that has no pending
 * cancel request, or null when the job is not in that state.
 */
export function triggerRunIdToCheck(candidate: JobRunControlRow) {
  if (candidate.status !== "running" || candidate.cancel_requested_at) {
    return null;
  }
  if (getJobRunRuntimeProvider(candidate) !== "trigger") return null;
  return candidate.runtime_run_id;
}

/** Marks the job run failed and closes its open flow children. */
async function failJobRunAfterRuntimeEnded(
  candidate: JobRunControlRow,
  runtimeStatus: string
): Promise<boolean> {
  const reconciledAt = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("job_runs")
    .update({
      status: "failed",
      completed_at: reconciledAt,
      error: RECONCILED_RUNTIME_ENDED,
      cancel_error: null,
    })
    .eq("id", candidate.id)
    .eq("status", "running")
    .select("id");

  if (error) {
    throw new Error(`Failed to reconcile ended runtime: ${error.message}`);
  }
  // The task finalized the row itself between our read and this write.
  if (!data || data.length === 0) return false;

  await cancelPendingFlowWaits(candidate.id, reconciledAt);
  await cancelRunningFlowNodeRuns(
    candidate.id,
    RECONCILED_RUNTIME_ENDED,
    reconciledAt
  );

  const userId = await resolveJobRunControlUserIdSafely(candidate);
  await logJobRunControlEvent(candidate, {
    userId: userId ?? undefined,
    outcome: "reconciled",
    reason: RECONCILED_RUNTIME_ENDED,
    metadata: {
      reconciled_outcome: "failed",
      completed_at: reconciledAt,
      runtime_run_id: candidate.runtime_run_id,
      runtime_status: runtimeStatus,
    },
  });

  await releaseQueuedJobsAfterTerminalRun(candidate.id);
  return true;
}

/**
 * Fails a running job run whose Trigger run has already ended (crashed,
 * out of memory, failed, cancelled outside Mogplex). Without this the row
 * stays "running" until the six-hour zombie reaper cancels it.
 * Returns no result when the run is still live or its state is unknown.
 */
export async function reconcileEndedTriggerJobRun(
  candidate: JobRunControlRow,
  runtimeRunId: string,
  deps: RuntimeReconcileDeps
): Promise<ReconcileJobRunResult[]> {
  let runtime: TriggerRunSnapshot | null;
  try {
    runtime = await deps.retrieveRun(runtimeRunId);
  } catch (error) {
    console.warn("[job-reconcile] failed to read Trigger run", {
      jobRunId: candidate.id,
      runtimeRunId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [
      {
        jobRunId: candidate.id,
        outcome: "skipped",
        reason: "RUNTIME_LOOKUP_FAILED",
      },
    ];
  }

  if (!runtime || runtimeCompletion(runtime.status) === null) return [];

  const failed = await failJobRunAfterRuntimeEnded(candidate, runtime.status);
  if (!failed) return [];

  return [
    {
      jobRunId: candidate.id,
      outcome: "failed",
      reason: RECONCILED_RUNTIME_ENDED,
    },
  ];
}
