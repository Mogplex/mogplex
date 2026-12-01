import { describe, expect, it } from "vitest";
import {
  summarizeParallelGroup,
  type ParallelLaneExecutionRow,
  type ParallelLaneSessionRow,
} from "./parallel-summary";
import type { ControlSessionQueue } from "./session-types";

const GROUP = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";

function session(
  id: string,
  overrides: Partial<ParallelLaneSessionRow> = {}
): ParallelLaneSessionRow {
  return {
    id,
    title: "Add dark mode",
    model_id: "openai/gpt-5",
    archived: false,
    ...overrides,
  };
}

function queue(overrides: Partial<ControlSessionQueue>): ControlSessionQueue {
  return {
    status: "done",
    displayTitle: "Add dark mode",
    repo: "acme/widgets",
    branch: null,
    pullRequest: null,
    costCents: null,
    startedAt: null,
    ...overrides,
  };
}

const editPatch =
  "--- a/app/theme.ts\n+++ b/app/theme.ts\n@@ -1 +1,2 @@\n-light\n+dark\n+auto\n";

function edit(conversation: string, id: string): ParallelLaneExecutionRow {
  return {
    conversation_id: conversation,
    tool_call_id: id,
    tool_name: "edit_file",
    input: { path: "app/theme.ts" },
    output: { ok: true, diff: editPatch },
  };
}

function checks(
  conversation: string,
  statuses: Record<string, string>,
  verified: boolean
): ParallelLaneExecutionRow {
  return {
    conversation_id: conversation,
    tool_call_id: `checks-${conversation}`,
    tool_name: "run_checks",
    input: null,
    output: {
      verified,
      error: null,
      checks: ["typecheck", "lint", "build", "test"].map((kind) => ({
        kind,
        status: statuses[kind] ?? "passed",
        exitCode: statuses[kind] === "failed" ? 1 : 0,
      })),
    },
  };
}

describe("summarizeParallelGroup", () => {
  it("should report each lane's files, checks, and work-queue state in lane order", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [
        session("lane-a"),
        session("lane-b", {
          model_id: "anthropic/claude-sonnet-5",
          archived: true,
        }),
        session("lane-c"),
      ],
      queues: new Map([
        [
          "lane-a",
          queue({
            status: "pr_open",
            branch: "mogplex/lane-a",
            costCents: 42,
            pullRequest: {
              number: 7,
              state: "open",
              draft: false,
              checks: "success",
              ready: false,
            },
          }),
        ],
        ["lane-b", queue({ status: "running" })],
      ]),
      executions: [
        edit("lane-a", "e1"),
        checks("lane-a", {}, true),
        checks("lane-b", { test: "failed" }, false),
      ],
    });

    expect(summary.lanes.map((lane) => lane.lane)).toEqual([1, 2, 3]);
    const [a, b, c] = summary.lanes;
    expect(a).toMatchObject({
      sessionId: "lane-a",
      files: [{ path: "app/theme.ts", additions: 2, deletions: 1 }],
      additions: 2,
      deletions: 1,
      queue: { status: "pr_open", branch: "mogplex/lane-a", costCents: 42 },
      checks: { headline: "All checks passed", verified: true },
    });
    expect(a.checks?.rows).toHaveLength(4);
    expect(b).toMatchObject({
      archived: true,
      modelId: "anthropic/claude-sonnet-5",
      files: [],
      queue: { status: "running" },
      checks: { headline: "1 check failed", verified: false },
    });
    expect(c).toMatchObject({ files: [], checks: null });
    expect(c.queue).toBeUndefined();
  });

  it("should not call checks passed unless the receipt verified them", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [session("lane-a")],
      queues: new Map(),
      executions: [checks("lane-a", {}, false)],
    });
    expect(summary.lanes[0].checks).toMatchObject({
      verified: false,
      headline: "Checks unavailable",
    });
  });

  it("should ignore a malformed check receipt", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [session("lane-a")],
      queues: new Map(),
      executions: [
        {
          conversation_id: "lane-a",
          tool_call_id: "bad",
          tool_name: "run_checks",
          input: null,
          output: { verified: null, checks: [] },
        },
      ],
    });
    expect(summary.lanes[0].checks).toBeNull();
  });
});
