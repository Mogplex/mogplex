import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import {
  buildParallelLanePromptBlock,
  groupParallelLanes,
  laneLabel,
  lanePosition,
  parseParallelGroupId,
  resizeLaneModels,
  resolveLaneModels,
  summarizeParallelGroup,
  type ParallelLaneCallRow,
  type ParallelLaneSessionRow,
} from "./parallel-runs";

const GROUP = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";

function session(
  id: string,
  messages: UIMessage[] = [],
  overrides: Partial<ParallelLaneSessionRow> = {}
): ParallelLaneSessionRow {
  return {
    id,
    title: "Add dark mode",
    model_id: "openai/gpt-5",
    archived: false,
    orchestration_run_id: `run-${id}`,
    messages,
    ...overrides,
  };
}

function call(
  conversationId: string,
  status: string,
  startedAt: string,
  tokens = 0
): ParallelLaneCallRow {
  return {
    conversation_id: conversationId,
    status,
    input_tokens: tokens,
    output_tokens: tokens / 2,
    cost_usd: "0.25",
    started_at: startedAt,
  };
}

const editPatch =
  "--- a/app/theme.ts\n+++ b/app/theme.ts\n@@ -1 +1,2 @@\n-light\n+dark\n+auto\n";

function workedLane(verification: unknown, prUrl?: string): UIMessage[] {
  return [
    {
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "Add dark mode" }],
    },
    {
      id: "a1",
      role: "assistant",
      metadata: { repository_verification: verification },
      parts: [
        {
          type: "tool-edit_file",
          toolCallId: "edit-1",
          state: "output-available",
          input: { path: "app/theme.ts" },
          output: { ok: true, diff: editPatch },
        },
        ...(prUrl
          ? [
              {
                type: "tool-open_pr" as const,
                toolCallId: "pr-1",
                state: "output-available" as const,
                input: {},
                output: { ok: true, pullRequestUrl: prUrl },
              },
            ]
          : []),
      ],
    },
  ];
}

function verification(statuses: Record<string, string>, verified: boolean) {
  return {
    version: 1,
    changed: true,
    required: false,
    verified,
    error: null,
    checks: ["typecheck", "lint", "build", "test"].map((kind) => ({
      kind,
      command: `pnpm ${kind}`,
      status: statuses[kind] ?? "passed",
      exitCode: statuses[kind] === "failed" ? 1 : 0,
    })),
  };
}

describe("parallel group ids", () => {
  it("should accept a missing or uuid group id and reject anything else", () => {
    expect(parseParallelGroupId(undefined)).toEqual({ ok: true, value: null });
    expect(parseParallelGroupId(null)).toEqual({ ok: true, value: null });
    expect(parseParallelGroupId(GROUP.toUpperCase())).toEqual({
      ok: true,
      value: GROUP,
    });
    expect(parseParallelGroupId("lane-1")).toEqual({ ok: false });
    expect(parseParallelGroupId(42)).toEqual({ ok: false });
  });
});

describe("lane models", () => {
  it("should keep lane 1 on the composer model and default added lanes to the same model", () => {
    const resized = resizeLaneModels([null, "anthropic/claude-sonnet-5"], 3);
    expect(resized).toEqual([null, "anthropic/claude-sonnet-5", null]);
    expect(resolveLaneModels(resized, "openai/gpt-5")).toEqual([
      "openai/gpt-5",
      "anthropic/claude-sonnet-5",
      "openai/gpt-5",
    ]);
  });

  it("should reset lane 1 to follow the composer even if a stale pick is passed", () => {
    expect(resizeLaneModels(["stale/model", "x/y"], 2)).toEqual([null, "x/y"]);
  });

  it("should never shrink below one lane and keeps no upper bound", () => {
    expect(resizeLaneModels([null, "x"], 0)).toEqual([null]);
    expect(resizeLaneModels([], Number.NaN)).toEqual([null]);
    expect(resizeLaneModels([], 12)).toHaveLength(12);
  });
});

describe("lane position", () => {
  it("should number lanes from 1 in lane order", () => {
    const position = lanePosition(["a", "b", "c"], "b");
    expect(position).toEqual({ index: 2, count: 3 });
    expect(laneLabel(position!)).toBe("Lane 2 of 3");
    expect(lanePosition(["a"], "z")).toBeNull();
  });

  it("should tell a lane's coordinator to isolate its work in its own worktree", () => {
    const block = buildParallelLanePromptBlock({ index: 2, count: 3 });
    expect(block).toContain("lane 2 of 3");
    expect(block).toContain("spawn_worktree");
    expect(block).toContain(".worktrees/<worktree id>/");
    expect(block).toContain("never edit files");
    expect(buildParallelLanePromptBlock({ index: 1, count: 1 })).toBe("");
    expect(buildParallelLanePromptBlock(null)).toBe("");
  });
});

describe("groupParallelLanes", () => {
  it("should fold sibling lanes into one item at the first lane's position", () => {
    const rows = [
      { id: "solo-1" },
      { id: "lane-b", parallel_group_id: GROUP },
      { id: "solo-2", parallel_group_id: null },
      { id: "lane-a", parallel_group_id: GROUP },
      { id: "alone", parallel_group_id: "other-group" },
    ];
    expect(groupParallelLanes(rows)).toEqual([
      { kind: "session", session: rows[0] },
      { kind: "lanes", groupId: GROUP, sessions: [rows[1], rows[3]] },
      { kind: "session", session: rows[2] },
      { kind: "session", session: rows[4] },
    ]);
  });
});

describe("summarizeParallelGroup", () => {
  it("should report each lane's files, checks, pull request, usage, and status in lane order", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [
        session(
          "lane-a",
          workedLane(
            verification({}, true),
            "https://github.com/acme/widgets/pull/7"
          )
        ),
        session("lane-b", workedLane(verification({ test: "failed" }, false)), {
          model_id: "anthropic/claude-sonnet-5",
          archived: true,
        }),
        session("lane-c"),
      ],
      calls: [
        call("lane-a", "failed", "2026-12-01T10:00:00Z", 100),
        call("lane-a", "success", "2026-12-01T11:00:00Z", 300),
        call("lane-b", "streaming", "2026-12-01T10:30:00Z", 50),
        call("someone-else", "success", "2026-12-01T10:30:00Z", 999),
      ],
      worktrees: [
        {
          run_id: "run-lane-a",
          branch_name: "mogplex/lane-a",
          status: "active",
        },
        { run_id: "run-lane-b", branch_name: "mogplex/old", status: "pruned" },
      ],
    });

    expect(summary.lanes.map((lane) => lane.lane)).toEqual([1, 2, 3]);
    const [a, b, c] = summary.lanes;
    expect(a).toMatchObject({
      status: "succeeded",
      files: [{ path: "app/theme.ts", additions: 2, deletions: 1 }],
      additions: 2,
      deletions: 1,
      pullRequestUrl: "https://github.com/acme/widgets/pull/7",
      branches: ["mogplex/lane-a"],
      usage: { inputTokens: 400, outputTokens: 200, costUsd: 0.5 },
    });
    expect(a.checks).toMatchObject({
      headline: "All checks passed",
      verified: true,
    });
    expect(a.checks?.rows).toHaveLength(4);
    expect(b).toMatchObject({
      status: "running",
      archived: true,
      modelId: "anthropic/claude-sonnet-5",
      pullRequestUrl: null,
      branches: [],
    });
    expect(b.checks).toMatchObject({
      headline: "1 check failed",
      verified: false,
    });
    expect(c).toMatchObject({
      status: "not_started",
      files: [],
      checks: null,
      usage: null,
    });
  });

  it("should not call checks passed unless the gate verified them", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [session("lane-a", workedLane(verification({}, false)))],
      calls: [],
      worktrees: [],
    });
    expect(summary.lanes[0].checks).toMatchObject({
      verified: false,
      headline: "Checks unavailable",
    });
  });

  it("should ignore malformed stored transcripts and pull request urls", () => {
    const summary = summarizeParallelGroup({
      groupId: GROUP,
      sessions: [
        session("lane-a", [
          "not a message",
          {
            id: "a1",
            role: "assistant",
            parts: [
              {
                type: "tool-open_pr",
                toolCallId: "pr",
                state: "output-available",
                input: {},
                output: { pullRequestUrl: "https://evil.test/pull/1" },
              },
            ],
          },
        ] as unknown as UIMessage[]),
      ],
      calls: [],
      worktrees: [],
    });
    expect(summary.lanes[0]).toMatchObject({
      pullRequestUrl: null,
      files: [],
      status: "not_started",
    });
  });
});
