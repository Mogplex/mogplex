import { getJobRunRuntimeProvider } from "@/lib/job-run-runtime";
import { runtimeCompletion } from "@/lib/mogplex-api/run-runtime";
import { isTriggerRuntimeConfigured } from "@/lib/runtime-providers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { TRIGGER_TASK_IDS } from "@/lib/trigger/task-ids";
import type {
  JobRunControlRow,
  ReconcileJobRunResult,
} from "./job-run-cancel-types";
import { JOB_RUN_CONTROL_SELECT } from "./job-run-cancel-types";
import {
  cancelPendingFlowWaits,
  cancelRunningFlowNodeRuns,
  releaseQueuedJobsAfterTerminalRun,
} from "./job-run-cancel-child-ops";
import {
  logJobRunControlEvent,
  resolveJobRunControlUserIdSafely,
} from "./job-run-cancel-logging";
import { finalizeJobRunCancelled } from "./job-run-cancel-persistence";

export const RECONCILED_RUNTIME_ENDED = "RECONCILED_RUNTIME_ENDED";
export const RECONCILED_RUNTIME_CANCELED = "RECONCILED_RUNTIME_CANCELED";

type TriggerRunSnapshot = {
  id: string;
  status: string;
  taskIdentifier: string;
};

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
 * Loads job runs the reconcile cron acts on: open cancel requests first, then
 * running Trigger jobs, oldest first so a full batch cannot starve old rows.
 */
export async function loadJobRunReconcileCandidates(limit: number) {
  const { data, error } = await supabaseAdmin
    .from("job_runs")
    .select(JOB_RUN_CONTROL_SELECT)
    .or(
      "and(cancel_requested_at.not.is.null,cancelled_at.is.null),and(status.eq.running,runtime_provider.eq.trigger,workflow_run_id.is.null)"
    )
    .order("cancel_requested_at", { ascending: true, nullsFirst: false })
    .order("started_at", { ascending: true, nullsFirst: true })
    .limit(limit);

  if (error) {
    throw new Error(
      `Failed to load reconciliation candidates: ${error.message}`
    );
  }

  return (data || []) as unknown as JobRunControlRow[];
}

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

type RuntimeLookup =
  | { kind: "live" }
  | { kind: "ended"; status: string }
  | { kind: "skipped"; reason: string };

/** Reads the Trigger run and reports whether it reached a final status. */
async function lookUpRuntime(
  jobRunId: string,
  runtimeRunId: string,
  deps: RuntimeReconcileDeps
): Promise<RuntimeLookup> {
  let runtime: TriggerRunSnapshot | null;
  try {
    runtime = await deps.retrieveRun(runtimeRunId);
  } catch (error) {
    console.warn("[job-reconcile] failed to read Trigger run", {
      jobRunId,
      runtimeRunId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { kind: "skipped", reason: "RUNTIME_LOOKUP_FAILED" };
  }

  if (!runtime) return { kind: "live" };
  if (
    runtime.id !== runtimeRunId ||
    runtime.taskIdentifier !== TRIGGER_TASK_IDS.automationJob
  ) {
    return { kind: "skipped", reason: "RUNTIME_RUN_MISMATCH" };
  }
  if (runtimeCompletion(runtime.status) === null) return { kind: "live" };
  return { kind: "ended", status: runtime.status };
}

/** Fails the row unless the task or a cancel request got there first. */
async function failRunningJobRun(jobRunId: string, completedAt: string) {
  const { data, error } = await supabaseAdmin
    .from("job_runs")
    .update({
      status: "failed",
      completed_at: completedAt,
      error: RECONCILED_RUNTIME_ENDED,
      cancel_error: null,
    })
    .eq("id", jobRunId)
    .eq("status", "running")
    .is("cancel_requested_at", null)
    .select("id");

  if (error) {
    throw new Error(`Failed to reconcile ended runtime: ${error.message}`);
  }
  return Boolean(data && data.length > 0);
}

/** Records a CANCELED Trigger run as a cancelled job run. */
async function cancelRunningJobRun(jobRunId: string, cancelledAt: string) {
  const final = await finalizeJobRunCancelled({
    jobRunId,
    cancelRequestedAt: cancelledAt,
    cancelledAt,
    reason: RECONCILED_RUNTIME_CANCELED,
    cancelError: null,
  });
  return final?.status === "cancelled";
}

/** Closes the job's open children, then writes its terminal status. */
async function finalizeAfterRuntimeEnded(
  candidate: JobRunControlRow,
  runtimeStatus: string
): Promise<ReconcileJobRunResult[]> {
  const reconciledAt = new Date().toISOString();
  const cancelled = runtimeStatus === "CANCELED";
  const reason = cancelled
    ? RECONCILED_RUNTIME_CANCELED
    : RECONCILED_RUNTIME_ENDED;

  await cancelPendingFlowWaits(candidate.id, reconciledAt);
  await cancelRunningFlowNodeRuns(candidate.id, reason, reconciledAt);

  const written = cancelled
    ? await cancelRunningJobRun(candidate.id, reconciledAt)
    : await failRunningJobRun(candidate.id, reconciledAt);
  // The task finalized the row itself, or a user cancel is in flight.
  if (!written) return [];

  const userId = await resolveJobRunControlUserIdSafely(candidate);
  await logJobRunControlEvent(candidate, {
    userId: userId ?? undefined,
    outcome: "reconciled",
    reason,
    metadata: {
      reconciled_outcome: cancelled ? "cancelled" : "failed",
      completed_at: reconciledAt,
      runtime_run_id: candidate.runtime_run_id,
      runtime_status: runtimeStatus,
    },
  });

  await releaseQueuedJobsAfterTerminalRun(candidate.id);
  return [
    {
      jobRunId: candidate.id,
      outcome: cancelled ? "cancelled" : "failed",
      reason,
    },
  ];
}

/**
 * Ends a running job run whose Trigger run has already ended (crashed, out
 * of memory, failed, cancelled outside Mogplex). Without this the row stays
 * "running" until the six-hour zombie reaper cancels it.
 * Returns no result when the run is still live or its state is unknown.
 */
export async function reconcileEndedTriggerJobRun(
  candidate: JobRunControlRow,
  runtimeRunId: string,
  deps: RuntimeReconcileDeps
): Promise<ReconcileJobRunResult[]> {
  const lookup = await lookUpRuntime(candidate.id, runtimeRunId, deps);
  if (lookup.kind === "live") return [];
  if (lookup.kind === "skipped") {
    return [
      { jobRunId: candidate.id, outcome: "skipped", reason: lookup.reason },
    ];
  }

  try {
    return await finalizeAfterRuntimeEnded(candidate, lookup.status);
  } catch (error) {
    console.error("[job-reconcile] failed to finalize ended job run", {
      jobRunId: candidate.id,
      runtimeRunId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [
      {
        jobRunId: candidate.id,
        outcome: "skipped",
        reason: "RUNTIME_RECONCILE_FAILED",
      },
    ];
  }
}
