import assert from "node:assert/strict";
import test from "node:test";
import {
  type JobRunRow,
  loadJobRunCancelModule,
  withPatchedCancellationStore,
} from "./helpers/job-run-cancel-fixtures";

const startedAt = "2026-12-02T01:00:00.000Z";

function runningTriggerJob(id: string, runtimeRunId: string): JobRunRow {
  return {
    id,
    status: "running",
    assignment_id: null,
    trigger_id: "trigger-1",
    flow_id: null,
    flow_version_id: null,
    retry_of_job_run_id: null,
    runtime_provider: "trigger",
    runtime_run_id: runtimeRunId,
    workflow_run_id: null,
    created_at: startedAt,
    started_at: startedAt,
    completed_at: null,
    duration_ms: null,
    error: null,
    cancel_requested_at: null,
    cancelled_at: null,
    cancel_reason: null,
    cancel_error: null,
    metadata: { repo_id: "repo-1", source_type: "pr_opened" },
  };
}

const triggers = [{ id: "trigger-1", user_id: "user-1" }];
const noCancel = async () => {};

test("should fail a running job when its Trigger run crashed", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-crashed", "run_crashed")],
      triggers,
      flowWaits: [
        {
          id: "wait-1",
          job_run_id: "job-crashed",
          status: "waiting",
          resume_payload: null,
        },
      ],
      cancelImpl: noCancel,
    },
    async ({ jobRuns, flowWaits, dispatchEvents }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => ({ id, status: "CRASHED" }),
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-crashed",
          outcome: "failed",
          reason: "RECONCILED_RUNTIME_ENDED",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "failed");
      assert.equal(jobRuns[0]?.error, "RECONCILED_RUNTIME_ENDED");
      assert.equal(typeof jobRuns[0]?.completed_at, "string");
      assert.equal(flowWaits[0]?.status, "cancelled");
      assert.deepEqual(
        dispatchEvents.map((event) => ({
          userId: event.user_id,
          outcome: event.outcome,
          reason: event.reason,
        })),
        [
          {
            userId: "user-1",
            outcome: "reconciled",
            reason: "RECONCILED_RUNTIME_ENDED",
          },
        ]
      );
    }
  );
});

test("should leave a job running when its Trigger run is still executing", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-live", "run_live")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns, dispatchEvents }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => ({ id, status: "EXECUTING" }),
      });

      assert.deepEqual(results, []);
      assert.equal(jobRuns[0]?.status, "running");
      assert.equal(jobRuns[0]?.completed_at, null);
      assert.equal(dispatchEvents.length, 0);
    }
  );
});

test("should skip one job and keep going when its Trigger lookup fails", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [
        runningTriggerJob("job-unknown", "run_unknown"),
        runningTriggerJob("job-failed", "run_failed"),
      ],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => {
          if (id === "run_unknown") throw new Error("Trigger API unavailable");
          return { id, status: "SYSTEM_FAILURE" };
        },
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-unknown",
          outcome: "skipped",
          reason: "RUNTIME_LOOKUP_FAILED",
        },
        {
          jobRunId: "job-failed",
          outcome: "failed",
          reason: "RECONCILED_RUNTIME_ENDED",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "running");
      assert.equal(jobRuns[1]?.status, "failed");
    }
  );
});

test("should leave a job running when Trigger is not configured", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-local", "run_local")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async () => null,
      });

      assert.deepEqual(results, []);
      assert.equal(jobRuns[0]?.status, "running");
    }
  );
});

test("should keep the task's own result when the job finishes during the check", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-finishing", "run_finishing")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns, dispatchEvents }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => {
          const job = jobRuns[0];
          if (job) {
            job.status = "success";
            job.completed_at = "2026-12-02T01:30:00.000Z";
          }
          return { id, status: "COMPLETED" };
        },
      });

      assert.deepEqual(results, []);
      assert.equal(jobRuns[0]?.status, "success");
      assert.equal(jobRuns[0]?.error, null);
      assert.equal(dispatchEvents.length, 0);
    }
  );
});
