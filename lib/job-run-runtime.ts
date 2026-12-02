import type { runs } from "@trigger.dev/sdk/v3";
import type { BackgroundRuntimeProvider } from "@/lib/runtime-providers";

type RuntimeBackedJobRun = {
  runtime_provider?: BackgroundRuntimeProvider | null;
  runtime_run_id?: string | null;
  workflow_run_id?: string | null;
};

export function getJobRunRuntimeProvider(
  run: RuntimeBackedJobRun
): BackgroundRuntimeProvider | null {
  if (run.runtime_provider) return run.runtime_provider;
  return run.workflow_run_id ? "workflow" : null;
}

export function getJobRunRuntimeRunId(run: RuntimeBackedJobRun) {
  return run.runtime_run_id ?? run.workflow_run_id ?? null;
}

/** Every run status the Trigger.dev SDK's `runs.retrieve` can return. */
export type TriggerRunStatus = Awaited<
  ReturnType<typeof runs.retrieve>
>["status"];

// Keyed by the SDK's own status type, so a status added in an SDK upgrade
// fails typecheck here until it is classified. Final states per
// https://trigger.dev/docs/runs#final-states. INTERRUPTED is the run engine's
// internal status: SDK 4.8.3 reports it as FAILED, but an SDK or API that
// passes it through must still close the row.
const TRIGGER_RUN_STATUS_IS_FINAL: Record<
  TriggerRunStatus | "INTERRUPTED",
  boolean
> = {
  PENDING_VERSION: false,
  QUEUED: false,
  DEQUEUED: false,
  DELAYED: false,
  EXECUTING: false,
  WAITING: false,
  COMPLETED: true,
  CANCELED: true,
  FAILED: true,
  CRASHED: true,
  SYSTEM_FAILURE: true,
  EXPIRED: true,
  TIMED_OUT: true,
  INTERRUPTED: true,
};

const FINAL_TRIGGER_RUN_STATUSES = new Set(
  Object.entries(TRIGGER_RUN_STATUS_IS_FINAL).flatMap(([status, isFinal]) =>
    isFinal ? [status] : []
  )
);

/** True when a Trigger.dev run status can no longer change. */
export function isFinalTriggerRunStatus(status: string) {
  return FINAL_TRIGGER_RUN_STATUSES.has(status);
}
