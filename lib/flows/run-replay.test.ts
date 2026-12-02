import { describe, expect, it } from "vitest";
import type { FlowNodeRun, FlowRunAiCallDetail } from "@/lib/types";
import {
  buildReplayLogs,
  buildReplaySteps,
  formatReplayClock,
  formatTokenCount,
  parseExitCode,
  replayFrame,
  replayNodeUsage,
  type ReplayRun,
} from "./run-replay";

const RUN_START = "2026-12-01T20:09:00.000Z";

function at(seconds: number) {
  return new Date(Date.parse(RUN_START) + seconds * 1000).toISOString();
}

function nodeRun(
  overrides: Partial<FlowNodeRun> & Pick<FlowNodeRun, "node_id">
): FlowNodeRun {
  return {
    id: `nr-${overrides.node_id}`,
    user_id: "u",
    job_run_id: "job-1",
    flow_id: "flow-1",
    flow_version_id: null,
    node_type: "agent",
    node_label: overrides.node_id,
    status: "success",
    started_at: null,
    completed_at: null,
    duration_ms: null,
    error: null,
    output: null,
    created_at: RUN_START,
    ...overrides,
  };
}

function aiCall(
  overrides: Partial<FlowRunAiCallDetail> & { nodeId: string }
): FlowRunAiCallDetail {
  const { nodeId, ...rest } = overrides;
  return {
    id: `call-${nodeId}`,
    user_id: "u",
    type: "agent",
    model: "anthropic/claude-sonnet",
    input_tokens: 1000,
    output_tokens: 200,
    cache_read_input_tokens: null,
    cache_creation_input_tokens: null,
    reasoning_tokens: null,
    gateway_generation_id: null,
    cost_source: "gateway",
    total_tokens: 1200,
    cost_usd: 0.05,
    duration_ms: 1000,
    started_at: at(1),
    completed_at: at(2),
    status: "success",
    error: null,
    conversation_id: null,
    job_run_id: "job-1",
    repo_id: "repo-1",
    limit_claim_id: null,
    cancel_requested_at: null,
    control_state: "active",
    runtime_command_id: null,
    tool_calls_count: 0,
    tool_calls: [],
    metadata: { flow_node_id: nodeId },
    sandbox_context: null,
    events: [],
    ...rest,
  } as FlowRunAiCallDetail;
}

// start -> build -(done)-> end, build -(error)-> notify
const EDGES = [
  { id: "e-start-build", source: "start", target: "build" },
  { id: "e-build-end", source: "build", target: "end" },
  {
    id: "e-build-notify",
    source: "build",
    target: "notify",
    sourceHandle: "error",
  },
];

function failedRun(): ReplayRun {
  return {
    id: "job-1",
    status: "failed",
    created_at: RUN_START,
    started_at: RUN_START,
    completed_at: at(48),
    node_runs: [
      nodeRun({
        node_id: "start",
        node_type: "start",
        started_at: at(0),
        completed_at: at(0.2),
        duration_ms: 200,
      }),
      nodeRun({
        node_id: "build",
        status: "failed",
        started_at: at(0.2),
        completed_at: at(48),
        duration_ms: 47_800,
        error: "harness exited 1",
      }),
      nodeRun({ node_id: "end", node_type: "end", status: "skipped" }),
    ],
    ai_calls: [
      aiCall({
        nodeId: "build",
        cost_usd: 0.11,
        input_tokens: 41_200,
        output_tokens: 6_800,
        tool_calls: [
          { name: "read_file", input_preview: "lib/a.ts", duration_ms: 100 },
          { name: "edit_file", input_preview: "lib/b.ts", duration_ms: 300 },
          {
            name: "run_command",
            input_preview: "pnpm build",
            duration_ms: 31_000,
          },
          {
            name: "run_command",
            input_preview: "pnpm lint",
            duration_ms: 2_000,
          },
        ],
        metadata: { flow_node_id: "build", sandbox_record_id: "sbx-rec-1" },
        sandbox_context: {
          sandbox_record_id: "sbx-rec-1",
          sandbox_id: "sbx_9k2f",
          compute_billing_source: "platform",
          billing_project_id: null,
          billing_team_id: null,
          preview_url: null,
        } as FlowRunAiCallDetail["sandbox_context"],
        events: [
          {
            id: "ev-1",
            ai_call_id: "call-build",
            user_id: "u",
            conversation_id: null,
            repo_id: null,
            event_type: "log",
            tool_name: null,
            message: "pnpm build",
            payload: {},
            created_at: at(10),
          },
          {
            id: "ev-2",
            ai_call_id: "call-build",
            user_id: "u",
            conversation_id: null,
            repo_id: null,
            event_type: "failed",
            tool_name: null,
            message: "Command failed with exit code 1.",
            payload: {},
            created_at: at(47),
          },
        ],
      }),
    ],
  };
}

describe("parseExitCode", () => {
  it("should read the exit code from harness and shell error lines", () => {
    expect(parseExitCode("harness exited 1")).toBe(1);
    expect(parseExitCode("Command failed with exit code 137.")).toBe(137);
    expect(parseExitCode("exit status 2")).toBe(2);
  });

  it("should return null when the error names no exit code", () => {
    expect(parseExitCode("TypeError: boom")).toBeNull();
    expect(parseExitCode(null)).toBeNull();
  });
});

describe("buildReplaySteps", () => {
  it("should order executed node runs by start time and leave out skipped nodes", () => {
    const steps = buildReplaySteps(failedRun());
    expect(steps.map((step) => step.nodeId)).toEqual(["start", "build"]);
    expect(steps[1]).toMatchObject({
      status: "failed",
      startMs: 200,
      endMs: 48_000,
      durationMs: 47_800,
      exitCode: 1,
      costUsd: 0.11,
    });
  });
});

describe("replayFrame", () => {
  it("should paint taken edges, the failed node and untaken nodes at the end of a failed run", () => {
    const run = failedRun();
    const steps = buildReplaySteps(run);
    const frame = replayFrame(EDGES, steps, steps.length);

    expect(frame.nodes.get("start")?.variant).toBe("done");
    expect(frame.nodes.get("build")?.variant).toBe("fail");
    expect(frame.nodes.get("build")?.note).toBe("exit 1 · harness exited 1");
    expect(frame.nodes.get("build")?.lastRun).toEqual({
      status: "failed",
      durationMs: 47_800,
      costUsd: 0.11,
    });
    expect(frame.nodes.get("end")?.variant).toBe("skip");
    expect(frame.nodes.get("notify")?.variant).toBe("skip");
    expect(frame.edges.get("e-start-build")).toBe("taken");
    expect(frame.edges.get("e-build-end")).toBe("untaken");
    expect(frame.edges.get("e-build-notify")).toBe("untaken");
    expect(frame.failedStep?.nodeId).toBe("build");
    expect(frame.currentStep?.nodeId).toBe("build");
    expect(frame.elapsedMs).toBe(48_000);
    expect(frame.totalMs).toBe(48_000);
  });

  it("should show only the steps before the cursor while scrubbing", () => {
    const steps = buildReplaySteps(failedRun());
    const frame = replayFrame(EDGES, steps, 1);

    expect(frame.nodes.get("start")?.variant).toBe("done");
    expect(frame.nodes.get("build")?.variant).toBe("skip");
    expect(frame.edges.get("e-start-build")).toBe("untaken");
    expect(frame.failedStep).toBeNull();
    expect(frame.currentStep?.nodeId).toBe("start");
    expect(frame.elapsedMs).toBe(200);
  });

  it("should mark an error route as taken when the failure handler ran", () => {
    const run = failedRun();
    run.node_runs.push(
      nodeRun({
        node_id: "notify",
        node_type: "action",
        started_at: at(48),
        completed_at: at(49),
        duration_ms: 1000,
      })
    );
    const steps = buildReplaySteps(run);
    const frame = replayFrame(EDGES, steps, steps.length);

    expect(frame.edges.get("e-build-notify")).toBe("error");
    expect(frame.nodes.get("notify")?.variant).toBe("done");
  });

  it("should read bypassed nodes as skipped once a finished run is shown to its end", () => {
    const steps = buildReplaySteps(failedRun());
    const frame = replayFrame(EDGES, steps, steps.length, true);

    expect(frame.bypassed).toBe(true);
    expect(frame.nodes.get("end")?.lastRun?.status).toBe("skipped");
    expect(frame.nodes.get("notify")?.lastRun?.status).toBe("skipped");
  });

  it("should read nodes after the cursor as not run yet while scrubbing", () => {
    const steps = buildReplaySteps(failedRun());
    const frame = replayFrame(EDGES, steps, 1, true);

    expect(frame.bypassed).toBe(false);
    expect(frame.nodes.get("build")).toEqual({
      variant: "skip",
      lastRun: null,
      note: null,
    });
    expect(frame.nodes.get("end")?.lastRun).toBeNull();
  });

  it("should read nodes after the running one as not run yet in a run still in flight", () => {
    const run = failedRun();
    run.status = "running";
    run.node_runs = run.node_runs.slice(0, 2);
    run.node_runs[1] = { ...run.node_runs[1], status: "running", error: null };
    const steps = buildReplaySteps(run);
    const frame = replayFrame(EDGES, steps, steps.length, false);

    expect(frame.bypassed).toBe(false);
    expect(frame.nodes.get("end")?.lastRun).toBeNull();
    expect(frame.nodes.get("notify")?.lastRun).toBeNull();
  });

  it("should clamp a cursor outside the run to its ends", () => {
    const steps = buildReplaySteps(failedRun());
    expect(replayFrame(EDGES, steps, 99).cursor).toBe(2);
    expect(replayFrame(EDGES, steps, -3).cursor).toBe(0);
  });

  it("should keep a node that is still running in its default look", () => {
    const run = failedRun();
    run.status = "running";
    run.node_runs[1] = {
      ...run.node_runs[1],
      status: "running",
      completed_at: null,
      duration_ms: null,
      error: null,
    };
    const steps = buildReplaySteps(run);
    const frame = replayFrame(EDGES, steps, steps.length);

    expect(frame.nodes.get("build")?.variant).toBe("default");
    expect(frame.nodes.get("build")?.lastRun?.status).toBe("running");
    expect(frame.edges.get("e-start-build")).toBe("taken");
  });

  it("should reach the run's total at the end when a parallel step finishes before an earlier one", () => {
    const run = failedRun();
    run.node_runs = [
      nodeRun({ node_id: "start", started_at: at(0), completed_at: at(0.2) }),
      nodeRun({ node_id: "slow", started_at: at(0.2), completed_at: at(15) }),
      nodeRun({ node_id: "fast", started_at: at(0.3), completed_at: at(12) }),
    ];
    const steps = buildReplaySteps(run);
    const end = replayFrame(EDGES, steps, steps.length);

    expect(end.totalMs).toBe(15_000);
    expect(end.elapsedMs).toBe(end.totalMs);
    expect(replayFrame(EDGES, steps, 2).elapsedMs).toBe(15_000);
    expect(replayFrame(EDGES, steps, 1).elapsedMs).toBe(200);
  });
});

describe("replayNodeUsage", () => {
  it("should total a node's tokens and cost and keep its last three tool calls", () => {
    const usage = replayNodeUsage(failedRun(), "build");
    expect(usage.inputTokens).toBe(41_200);
    expect(usage.outputTokens).toBe(6_800);
    expect(usage.costUsd).toBe(0.11);
    expect(usage.sandboxRecordId).toBe("sbx-rec-1");
    expect(usage.sandboxId).toBe("sbx_9k2f");
    expect(usage.toolCalls.map((call) => call.detail)).toEqual([
      "lib/b.ts",
      "pnpm build",
      "pnpm lint",
    ]);
  });

  it("should report the whole run when no node is given", () => {
    const usage = replayNodeUsage(failedRun(), null);
    expect(usage.costUsd).toBe(0.11);
    expect(usage.toolCalls).toHaveLength(3);
  });

  it("should report nothing for a node without model calls", () => {
    const usage = replayNodeUsage(failedRun(), "start");
    expect(usage).toMatchObject({
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      sandboxRecordId: null,
      toolCalls: [],
    });
  });
});

describe("buildReplayLogs", () => {
  it("should interleave node and call events in time order", () => {
    const run = failedRun();
    const logs = buildReplayLogs(run, buildReplaySteps(run));
    expect(logs.map((line) => line.text)).toEqual([
      "start started",
      "start finished in 200ms",
      "build started",
      "pnpm build",
      "Command failed with exit code 1.",
      "build failed: harness exited 1",
    ]);
    expect(logs.at(-1)?.tone).toBe("error");
  });
});

describe("formatReplayClock", () => {
  it("should print a minutes and seconds position", () => {
    expect(formatReplayClock(48_000)).toBe("0:48");
    expect(formatReplayClock(64_500)).toBe("1:04");
    expect(formatReplayClock(null)).toBe("0:00");
  });
});

describe("formatTokenCount", () => {
  it("should abbreviate thousands and millions", () => {
    expect(formatTokenCount(980)).toBe("980");
    expect(formatTokenCount(41_200)).toBe("41.2k");
    expect(formatTokenCount(1_300_000)).toBe("1.3M");
    expect(formatTokenCount(null)).toBeNull();
  });
});
