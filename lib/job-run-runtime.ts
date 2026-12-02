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

const FINAL_TRIGGER_RUN_STATUSES = new Set([
  "COMPLETED",
  "CANCELED",
  "FAILED",
  "CRASHED",
  "SYSTEM_FAILURE",
  "EXPIRED",
  "TIMED_OUT",
]);

/** True when a Trigger.dev run status can no longer change. */
export function isFinalTriggerRunStatus(status: string) {
  return FINAL_TRIGGER_RUN_STATUSES.has(status);
}
