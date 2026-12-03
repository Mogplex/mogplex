import { afterEach, expect, it, vi } from "vitest";
import { resetFlowsE2ETestState } from "./test-store-state";
import { createDefaultFlowGraph } from "./graph";

afterEach(() => {
  resetFlowsE2ETestState();
  vi.unstubAllEnvs();
});

it("reports the failing step and timing only for the owned flow, without sending raw logs", async () => {
  vi.stubEnv("PLAYWRIGHT", "1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
  const { createRecentRunsTool } = await import("./assistant-recent-runs");
  const created = "2026-12-03T07:10:00.000Z";
  const failure = "AI provider timed out after 750s. token=private-fixture";
  resetFlowsE2ETestState({
    flows: [
      {
        id: "flow",
        user_id: "owner",
        name: "Nightly",
        description: null,
        notes: null,
        source_kind: "github",
        status: "active",
        installation_id: 1,
        published_version_id: null,
        draft_graph: createDefaultFlowGraph(),
        created_at: created,
        updated_at: created,
      },
    ],
    jobRuns: [
      {
        id: "run",
        flow_id: "flow",
        status: "failed",
        error: failure,
        started_at: created,
        created_at: created,
        last_start_attempt_at: null,
        metadata: { source_type: "schedule" },
      },
    ],
    flowNodeRuns: [
      {
        id: "step",
        user_id: "owner",
        job_run_id: "run",
        flow_id: "flow",
        flow_version_id: null,
        node_id: "apply",
        node_type: "agent",
        node_label: "Apply changes",
        status: "failed",
        error: failure,
        output: { text: "private-fixture" },
        started_at: created,
        completed_at: null,
        duration_ms: 750000,
        created_at: created,
      },
    ],
    dispatchEvents: [
      {
        id: "event",
        job_run_id: "run",
        trigger_id: null,
        outcome: "failed",
        reason: "AUTOMATION_TIMEOUT",
        created_at: created,
        metadata: { model_effective_timeout_ms: 750000 },
      },
    ],
  });
  const options = { toolCallId: "read", messages: [], context: {} };
  const read = (owner: string) =>
    createRecentRunsTool(owner, "flow").execute!({}, options);
  const result = await read("owner");
  expect(result).toMatchObject({
    runs: [
      {
        id: "run",
        trigger: "schedule",
        modelTimeoutMs: 750000,
        failure: expect.stringContaining("time limit"),
        steps: [{ label: "Apply changes", status: "failed" }],
      },
    ],
  });
  expect(JSON.stringify(result)).not.toContain("private-fixture");
  expect(await read("other-owner")).toEqual({
    error: "Run history could not be loaded.",
  });
});
