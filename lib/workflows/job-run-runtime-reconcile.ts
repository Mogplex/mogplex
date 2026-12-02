import {
  getJobRunRuntimeProvider,
  isFinalTriggerRunStatus,
} from "@/lib/job-run-runtime";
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

export const RECONCILED_RUNTIME_ENDED = "RECONCILED_RUNTIME_ENDED";
export const RECONCILED_RUNTIME_CANCELED = "RECONCILED_RUNTIME_CANCELED";

// Jobs younger than this are not looked up: they are almost always live, and
// skipping them keeps Trigger API calls per tick down.
const RUNTIME_CHECK_MIN_AGE_MS = 2 * 60 * 1000;
// Trigger lookups per tick run this many at a time.
const RUNTIME_LOOKUP_CONCURRENCY = 10;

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
 * Loads job runs the reconcile cron acts on: open cancel requests on rows
 * that can still be cancelled, then running Trigger jobs, oldest first. The
 * batch is shared; a cancel request on a row that already finished never
 * clears, so it is excluded or it would hold a slot on every tick.
 */
export async function loadJobRunReconcileCandidates(limit: number) {
  const { data, error } = await supabaseAdmin
    .from("job_runs")
    .select(JOB_RUN_CONTROL_SELECT)
    .or(
      "and(cancel_requested_at.not.is.null,cancelled_at.is.null,status.neq.success,status.neq.failed,status.neq.cancelled),and(status.eq.running,runtime_provider.eq.trigger,workflow_run_id.is.null)"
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
 * cancel request and is old enough to check, or null otherwise.
 */
function triggerRunIdToCheck(candidate: JobRunControlRow, now: number) {
  if (candidate.status !== "running" || candidate.cancel_requested_at) {
    return null;
  }
  if (getJobRunRuntimeProvider(candidate) !== "trigger") return null;
  const startedAt = Date.parse(candidate.started_at ?? candidate.created_at);
  if (now - startedAt < RUNTIME_CHECK_MIN_AGE_MS) return null;
  return candidate.runtime_run_id;
}

export type RuntimeLookup =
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
  if (!isFinalTriggerRunStatus(runtime.status)) return { kind: "live" };
  return { kind: "ended", status: runtime.status };
}

/**
 * Looks up the Trigger run of every eligible running candidate, a few at a
 * time. Candidates that are not eligible have no entry in the result.
 */
export async function lookUpCandidateRuntimes(
  candidates: readonly JobRunControlRow[],
  deps: RuntimeReconcileDeps
) {
  const now = Date.now();
  const lookups = new Map<string, RuntimeLookup>();
  const eligible = candidates.flatMap((candidate) => {
    const runtimeRunId = triggerRunIdToCheck(candidate, now);
    return runtimeRunId ? [{ jobRunId: candidate.id, runtimeRunId }] : [];
  });

  for (let i = 0; i < eligible.length; i += RUNTIME_LOOKUP_CONCURRENCY) {
    const batch = eligible.slice(i, i + RUNTIME_LOOKUP_CONCURRENCY);
    const results = await Promise.all(
      batch.map(({ jobRunId, runtimeRunId }) =>
        lookUpRuntime(jobRunId, runtimeRunId, deps)
      )
    );
    for (const [index, { jobRunId }] of batch.entries()) {
      const lookup = results[index];
      if (lookup) lookups.set(jobRunId, lookup);
    }
  }
  return lookups;
}

function durationMs(candidate: JobRunControlRow, endedAt: string) {
  if (!candidate.started_at) return null;
  return Math.max(0, Date.parse(endedAt) - Date.parse(candidate.started_at));
}

/** Writes the terminal status unless the task or a cancel request got there first. */
async function settleRunningJobRun(
  candidate: JobRunControlRow,
  cancelled: boolean,
  endedAt: string
) {
  const terminal = cancelled
    ? {
        status: "cancelled",
        error: null,
        cancel_requested_at: endedAt,
        cancelled_at: endedAt,
        cancel_reason: RECONCILED_RUNTIME_CANCELED,
      }
    : { status: "failed", error: RECONCILED_RUNTIME_ENDED };
  const { data, error } = await supabaseAdmin
    .from("job_runs")
    .update({
      ...terminal,
      completed_at: endedAt,
      duration_ms: durationMs(candidate, endedAt),
      cancel_error: null,
    })
    .eq("id", candidate.id)
    .eq("status", "running")
    .is("cancel_requested_at", null)
    .select("id");

  if (error) {
    throw new Error(`Failed to reconcile ended runtime: ${error.message}`);
  }
  return Boolean(data && data.length > 0);
}

/** Closes the job's open children, then writes its terminal status. */
async function finalizeAfterRuntimeEnded(
  candidate: JobRunControlRow,
  runtimeStatus: string
): Promise<ReconcileJobRunResult[]> {
  const endedAt = new Date().toISOString();
  const cancelled = runtimeStatus === "CANCELED";
  const reason = cancelled
    ? RECONCILED_RUNTIME_CANCELED
    : RECONCILED_RUNTIME_ENDED;

  // Children first, as cancelAutomationJobRun does: once the row is terminal
  // it leaves the candidate set, so a failed child update would never be
  // retried. If the write below loses, a task that finished on its own left
  // no open children; a user cancel would close the same children itself,
  // so they end closed either way, with this reason instead of the user's.
  await cancelPendingFlowWaits(candidate.id, endedAt);
  await cancelRunningFlowNodeRuns(candidate.id, reason, endedAt);

  const written = await settleRunningJobRun(candidate, cancelled, endedAt);
  if (!written) {
    return [
      {
        jobRunId: candidate.id,
        outcome: "skipped",
        reason: "RUNTIME_FINALIZED_ELSEWHERE",
      },
    ];
  }

  const userId = await resolveJobRunControlUserIdSafely(candidate);
  await logJobRunControlEvent(candidate, {
    userId: userId ?? undefined,
    outcome: "reconciled",
    reason,
    metadata: {
      reconciled_outcome: cancelled ? "cancelled" : "failed",
      completed_at: endedAt,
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
  lookup: RuntimeLookup
): Promise<ReconcileJobRunResult[]> {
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
      runtimeRunId: candidate.runtime_run_id,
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
