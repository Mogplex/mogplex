import { describe, expect, it } from "vitest";
import {
  buildParallelLanePromptBlock,
  describeLaneFailure,
  groupParallelLanes,
  laneLabel,
  lanePosition,
  parseParallelGroupId,
  resizeLaneModels,
  resolveLaneModels,
} from "./parallel-runs";

const GROUP = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";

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
});

describe("buildParallelLanePromptBlock", () => {
  const position = { index: 2, count: 3 };
  const worktree = {
    id: "0b6f2d4e-1c3a-4e5f-8a9b-1c2d3e4f5a6b",
    branch: "mogplex/lane-2",
    status: "active",
  };

  it("should ask a run turn without a worktree to create one", () => {
    const block = buildParallelLanePromptBlock(position, {
      worktrees: [],
      mode: "run",
    });
    expect(block).toContain("lane 2 of 3");
    expect(block).toContain("spawn_worktree");
    expect(block).toContain(".worktrees/<worktree id>/");
    expect(block).toContain("never edit files");
  });

  it("should only remind a lane that already has its worktree, never ask for another", () => {
    const block = buildParallelLanePromptBlock(position, {
      worktrees: [worktree],
      mode: "run",
    });
    expect(block).toContain("Work only in this lane's worktree");
    expect(block).toContain("mogplex/lane-2");
    expect(block).toContain(`.worktrees/${worktree.id}/`);
    expect(block).not.toContain("spawn_worktree");
    expect(block).not.toContain("plan_mission");
    expect(block.trim().split("\n")).toHaveLength(3);
  });

  it("should still ask for a worktree when the lane's only checkout failed", () => {
    const block = buildParallelLanePromptBlock(position, {
      worktrees: [{ ...worktree, status: "error" }],
      mode: "run",
    });
    expect(block).toContain("spawn_worktree");
  });

  it("should not tell a plan-only turn to override the editing default", () => {
    const block = buildParallelLanePromptBlock(position, {
      worktrees: [],
      mode: "plan",
    });
    expect(block).toContain("lane 2 of 3");
    expect(block).not.toContain("spawn_worktree");
    expect(block).not.toContain("overrides");
  });

  it("should render nothing for an ordinary session", () => {
    const context = { worktrees: [], mode: "run" as const };
    expect(buildParallelLanePromptBlock({ index: 1, count: 1 }, context)).toBe(
      ""
    );
    expect(buildParallelLanePromptBlock(null, context)).toBe("");
  });
});

describe("describeLaneFailure", () => {
  it("should name the real reason a sibling lane did not start", () => {
    const failure = { lane: 3, stage: "create" as const, error: null };
    expect(describeLaneFailure({ ...failure, status: 402 })).toBe(
      "Lane 3 was not created: a plan or rate limit was reached."
    );
    expect(describeLaneFailure({ ...failure, status: 429 })).toContain(
      "plan or rate limit"
    );
    expect(describeLaneFailure({ ...failure, status: 503 })).toContain(
      "server error"
    );
    expect(describeLaneFailure({ ...failure, status: null })).toContain(
      "connection failed"
    );
    expect(
      describeLaneFailure({
        ...failure,
        status: 400,
        error: "Invalid model_id",
      })
    ).toBe("Lane 3 was not created: Invalid model_id.");
    expect(
      describeLaneFailure({ ...failure, stage: "start", status: 500 })
    ).toBe(
      "Lane 3 did not start: a server error occurred. Retry shortly. Open the session to send the request again."
    );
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
