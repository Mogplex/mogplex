import { describe, expect, it } from "vitest";
import type { FlowNodeRun } from "@/lib/types";
import {
  agentNodeContract,
  formatRunClock,
  formatRunCost,
  formatRunMetrics,
  nodeLastRun,
  repositoryScopeLabel,
  runDurationMs,
  summarizeRunForStrip,
} from "./node-presentation";

function nodeRun(overrides: Partial<FlowNodeRun>): FlowNodeRun {
  return {
    id: "nr",
    user_id: "u",
    job_run_id: "j",
    flow_id: "f",
    flow_version_id: null,
    node_id: "agent-1",
    node_type: "agent",
    node_label: "Agent",
    status: "success",
    started_at: null,
    completed_at: null,
    duration_ms: 64_000,
    error: null,
    output: null,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("formatRunClock", () => {
  it("should format seconds, minutes with padded seconds, and hours", () => {
    expect(formatRunClock(48_000)).toBe("48s");
    expect(formatRunClock(64_000)).toBe("1m 04s");
    expect(formatRunClock(2 * 3_600_000 + 5 * 60_000)).toBe("2h 05m");
  });

  it("should return null for a missing or invalid duration", () => {
    expect(formatRunClock(null)).toBeNull();
    expect(formatRunClock(-1)).toBeNull();
  });
});

describe("formatRunCost", () => {
  it("should format to the cent and flag sub-cent costs", () => {
    expect(formatRunCost(0.18)).toBe("$0.18");
    expect(formatRunCost(0.004)).toBe("<$0.01");
    expect(formatRunCost(0)).toBe("$0.00");
    expect(formatRunCost(null)).toBeNull();
  });

  it("should join whichever metrics are known", () => {
    expect(formatRunMetrics(64_000, 0.18)).toBe("1m 04s · $0.18");
    expect(formatRunMetrics(null, 0.18)).toBe("$0.18");
    expect(formatRunMetrics(null, null)).toBe("");
  });
});

describe("runDurationMs", () => {
  it("should prefer the recorded duration and fall back to timestamps", () => {
    expect(
      runDurationMs({ duration_ms: 5, started_at: null, completed_at: null })
    ).toBe(5);
    expect(
      runDurationMs({
        duration_ms: null,
        started_at: "2026-12-01T00:00:00Z",
        completed_at: "2026-12-01T00:01:12Z",
      })
    ).toBe(72_000);
    expect(
      runDurationMs({ duration_ms: null, started_at: "x", completed_at: null })
    ).toBeNull();
  });
});

describe("nodeLastRun", () => {
  it("should read the latest node run for the node", () => {
    const run = {
      node_runs: [
        nodeRun({ status: "failed", duration_ms: 1_000 }),
        nodeRun({ status: "success", duration_ms: 2_000 }),
        nodeRun({ node_id: "other" }),
      ],
    };
    expect(nodeLastRun(run, "agent-1")).toEqual({
      status: "success",
      durationMs: 2_000,
      costUsd: null,
    });
    expect(nodeLastRun(run, "missing")).toBeNull();
    expect(nodeLastRun(null, "agent-1")).toBeNull();
  });
});

describe("agentNodeContract", () => {
  it("should describe a Mogplex task agent writing a PR into one repo", () => {
    expect(
      agentNodeContract({
        harness: "mogplex",
        role: "task",
        modelOverride: "claude-sonnet-5-5",
        skillCount: 3,
        repos: ["webrenew/previews"],
      })
    ).toEqual({
      runtime: "Mogplex",
      model: "claude-sonnet-5-5",
      skills: 3,
      writes: { verb: "writes PR", target: "webrenew/previews" },
    });
  });

  it("should fall back to the agent's model and the trigger repo", () => {
    const contract = agentNodeContract({
      harness: "mogplex",
      role: "review",
      agentModel: "gpt-5",
      skillCount: null,
    });
    expect(contract.model).toBe("gpt-5");
    expect(contract.writes).toEqual({
      verb: "writes review",
      target: "trigger repo",
    });
  });

  it("should not invent a model for a CLI harness without an override", () => {
    expect(
      agentNodeContract({ harness: "codex", role: "edit", skillCount: 0 }).model
    ).toBeNull();
  });

  it("should summarise several repositories", () => {
    expect(repositoryScopeLabel(["a/b", "c/d", "e/f"])).toBe("a/b +2");
  });
});

describe("summarizeRunForStrip", () => {
  it("should count executed steps and carry duration and cost", () => {
    expect(
      summarizeRunForStrip({
        node_runs: [
          nodeRun({}),
          nodeRun({ status: "skipped" }),
          nodeRun({ status: "failed" }),
        ],
        duration_ms: 72_000,
        started_at: null,
        completed_at: null,
        cost_usd: 0.18,
      })
    ).toEqual({ steps: 2, durationMs: 72_000, costUsd: 0.18 });
  });
});
