import assert from "node:assert/strict";
import test from "node:test";
import { TRIGGER_TASK_IDS } from "../../lib/trigger/task-ids";
import {
  type JobRunRow,
  loadJobRunCancelModule,
  withPatchedCancellationStore,
} from "./helpers/job-run-cancel-fixtures";

const startedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
const raceAt = new Date().toISOString();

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

function automationRun(id: string, status: string) {
  return { id, status, taskIdentifier: TRIGGER_TASK_IDS.automationJob };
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
      flowNodeRuns: [
        {
          id: "node-1",
          job_run_id: "job-crashed",
          status: "running",
          started_at: startedAt,
        },
      ],
      cancelImpl: noCancel,
    },
    async ({ jobRuns, flowWaits, flowNodeRuns, dispatchEvents }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => automationRun(id, "CRASHED"),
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
      assert.equal(flowNodeRuns[0]?.status, "cancelled");
      assert.equal(flowNodeRuns[0]?.error, "RECONCILED_RUNTIME_ENDED");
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

test("should fail a running job when its Trigger run was interrupted", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-interrupted", "run_interrupted")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => automationRun(id, "INTERRUPTED"),
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-interrupted",
          outcome: "failed",
          reason: "RECONCILED_RUNTIME_ENDED",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "failed");
    }
  );
});

test("should cancel a running job when its Trigger run was cancelled", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-canceled", "run_canceled")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => automationRun(id, "CANCELED"),
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-canceled",
          outcome: "cancelled",
          reason: "RECONCILED_RUNTIME_CANCELED",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "cancelled");
      assert.equal(jobRuns[0]?.cancel_reason, "RECONCILED_RUNTIME_CANCELED");
      assert.equal(typeof jobRuns[0]?.cancelled_at, "string");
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
        retrieveRun: async (id) => automationRun(id, "EXECUTING"),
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
          return automationRun(id, "SYSTEM_FAILURE");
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

test("should skip a job when Trigger returns a run of another task", async () => {
  await withPatchedCancellationStore(
    {
      jobRuns: [runningTriggerJob("job-other", "run_other")],
      triggers,
      cancelImpl: noCancel,
    },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => ({
          id,
          status: "CRASHED",
          taskIdentifier: "some-other-task",
        }),
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-other",
          outcome: "skipped",
          reason: "RUNTIME_RUN_MISMATCH",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "running");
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
      flowWaits: [
        {
          id: "wait-done",
          job_run_id: "job-finishing",
          status: "resumed",
          resume_payload: { ok: true },
        },
      ],
      flowNodeRuns: [
        { id: "node-done", job_run_id: "job-finishing", status: "completed" },
      ],
      cancelImpl: noCancel,
    },
    async ({ jobRuns, flowWaits, flowNodeRuns, dispatchEvents }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => {
          const job = jobRuns[0];
          if (job) {
            job.status = "success";
            job.completed_at = raceAt;
          }
          return automationRun(id, "COMPLETED");
        },
      });

      assert.deepEqual(results, [
        {
          jobRunId: "job-finishing",
          outcome: "skipped",
          reason: "RUNTIME_FINALIZED_ELSEWHERE",
        },
      ]);
      assert.equal(jobRuns[0]?.status, "success");
      assert.equal(jobRuns[0]?.error, null);
      assert.equal(flowWaits[0]?.status, "resumed");
      assert.equal(flowNodeRuns[0]?.status, "completed");
      assert.equal(dispatchEvents.length, 0);
    }
  );
});

for (const runtimeStatus of ["FAILED", "CANCELED"]) {
  test(`should leave the row to the user's cancel when it starts during the check (${runtimeStatus})`, async () => {
    await withPatchedCancellationStore(
      {
        jobRuns: [runningTriggerJob("job-cancelling", "run_cancelling")],
        triggers,
        flowNodeRuns: [
          {
            id: "node-open",
            job_run_id: "job-cancelling",
            status: "running",
            started_at: startedAt,
          },
        ],
        cancelImpl: noCancel,
      },
      async ({ jobRuns, flowNodeRuns, dispatchEvents }) => {
        const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();

        const results = await reconcileAutomationJobRuns(10, {
          retrieveRun: async (id) => {
            const job = jobRuns[0];
            if (job) {
              job.cancel_requested_at = raceAt;
              job.cancel_reason = "USER_REQUESTED";
            }
            return automationRun(id, runtimeStatus);
          },
        });

        assert.deepEqual(results, [
          {
            jobRunId: "job-cancelling",
            outcome: "skipped",
            reason: "RUNTIME_FINALIZED_ELSEWHERE",
          },
        ]);
        assert.equal(jobRuns[0]?.status, "running");
        assert.equal(jobRuns[0]?.error, null);
        assert.equal(jobRuns[0]?.cancel_reason, "USER_REQUESTED");
        // Closed here first; the user's cancel finds nothing left to close.
        assert.equal(flowNodeRuns[0]?.status, "cancelled");
        assert.equal(dispatchEvents.length, 0);
      }
    );
  });
}

test("should not ask Trigger about a job that started moments ago", async () => {
  const job = {
    ...runningTriggerJob("job-new", "run_new"),
    started_at: new Date().toISOString(),
  };
  await withPatchedCancellationStore(
    { jobRuns: [job], triggers, cancelImpl: noCancel },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();
      const looked: string[] = [];

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => {
          looked.push(id);
          return automationRun(id, "CRASHED");
        },
      });

      assert.deepEqual(looked, []);
      assert.deepEqual(results, []);
      assert.equal(jobRuns[0]?.status, "running");
    }
  );
});

test("should not ask Trigger about a running job that has a cancel request", async () => {
  const job = {
    ...runningTriggerJob("job-requested", "run_requested"),
    cancel_requested_at: raceAt,
    cancel_reason: "USER_REQUESTED",
  };
  await withPatchedCancellationStore(
    { jobRuns: [job], triggers, cancelImpl: noCancel },
    async ({ jobRuns }) => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();
      const looked: string[] = [];

      const results = await reconcileAutomationJobRuns(10, {
        retrieveRun: async (id) => {
          looked.push(id);
          return automationRun(id, "CANCELED");
        },
      });

      assert.deepEqual(looked, []);
      assert.equal(results[0]?.outcome, "cancelled");
      assert.equal(jobRuns[0]?.status, "cancelled");
      assert.equal(jobRuns[0]?.cancel_reason, "USER_REQUESTED");
    }
  );
});

test("should look up Trigger runs at most ten at a time when many jobs are running", async () => {
  const jobs = Array.from({ length: 25 }, (_, index) =>
    runningTriggerJob(`job-${index}`, `run_${index}`)
  );
  await withPatchedCancellationStore(
    { jobRuns: jobs, triggers, cancelImpl: noCancel },
    async () => {
      const { reconcileAutomationJobRuns } = await loadJobRunCancelModule();
      let inFlight = 0;
      let peak = 0;

      const results = await reconcileAutomationJobRuns(100, {
        retrieveRun: async (id) => {
          inFlight += 1;
          peak = Math.max(peak, inFlight);
          await new Promise((resolve) => setImmediate(resolve));
          inFlight -= 1;
          return automationRun(id, "EXECUTING");
        },
      });

      assert.deepEqual(results, []);
      assert.equal(peak, 10);
    }
  );
});
