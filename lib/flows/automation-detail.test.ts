import { describe, expect, it } from "vitest";
import type { FlowGraph } from "@/lib/types";
import {
  automationAgentRuntime,
  automationRunsLast7d,
  formatAutomationAverageRun,
  formatAutomationRepositories,
  formatAutomationSuccessRate,
} from "./automation-detail";

const day = (total: number, failed = 0) => ({ total, failed });

describe("automation detail stats", () => {
  it("should count the window's runs and the share that did not fail", () => {
    const days = [day(100, 1), day(0), day(113, 3)];
    expect(automationRunsLast7d(days)).toBe(213);
    expect(formatAutomationSuccessRate(days)).toBe("98.1%");
    expect(formatAutomationSuccessRate([day(4)])).toBe("100%");
  });

  it("should print a dash when nothing ran in the window", () => {
    expect(automationRunsLast7d(undefined)).toBe(0);
    expect(formatAutomationSuccessRate([day(0), day(0)])).toBe("—");
  });

  it("should describe the average run from whichever halves are known", () => {
    expect(formatAutomationAverageRun(0.31, 108_000)).toBe(
      "~$0.31 / run · ~1m 48s"
    );
    expect(formatAutomationAverageRun(0.31, null)).toBe("~$0.31 / run");
    expect(formatAutomationAverageRun(null, 48_000)).toBe("~48s");
    expect(formatAutomationAverageRun(undefined, undefined)).toBe("—");
  });

  it("should name one repository, count several, or fall back to the account", () => {
    expect(formatAutomationRepositories(["acme/web"], "acme")).toBe("acme/web");
    expect(formatAutomationRepositories(["a/b", "a/c"], "acme")).toBe(
      "2 repos"
    );
    expect(formatAutomationRepositories([], "acme")).toBe("All in acme");
    expect(formatAutomationRepositories([], null)).toBe("—");
  });
});

const agent = (
  id: string,
  data: {
    harness?: "mogplex" | "claude-code" | "codex";
    modelOverride?: string | null;
  }
): FlowGraph["nodes"][number] => ({
  id,
  type: "agent",
  position: { x: 0, y: 0 },
  data: { label: id, agentId: null, ...data },
});

describe("automationAgentRuntime", () => {
  it("should name the harness and model when every agent step agrees", () => {
    const graph: FlowGraph = {
      nodes: [
        agent("a", { harness: "codex", modelOverride: "openai/gpt-5.4" }),
        agent("b", { harness: "codex", modelOverride: "openai/gpt-5.4" }),
      ],
      edges: [],
    };
    expect(automationAgentRuntime(graph)).toEqual({
      harness: "Codex",
      model: "openai/gpt-5.4",
    });
  });

  it("should count harnesses and models when the steps differ, and default a missing override", () => {
    const graph: FlowGraph = {
      nodes: [
        agent("a", {}),
        agent("b", { harness: "claude-code", modelOverride: "anthropic/x" }),
      ],
      edges: [],
    };
    expect(automationAgentRuntime(graph)).toEqual({
      harness: "2 harnesses",
      model: "2 models",
    });
    expect(
      automationAgentRuntime({ nodes: [agent("a", {})], edges: [] })
    ).toEqual({ harness: "Mogplex", model: "Default from settings" });
  });

  it("should report nothing for a graph without agent steps", () => {
    expect(automationAgentRuntime(null)).toEqual({
      harness: null,
      model: null,
    });
  });
});
