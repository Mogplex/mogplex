import { describe, expect, it } from "vitest";
import type { FlowGraph } from "@/lib/types";
import {
  automationAgentRuntime,
  automationRunLabel,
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

  it("should leave a CLI harness's model to the harness when the step has no override", () => {
    expect(
      automationAgentRuntime({
        nodes: [agent("a", { harness: "claude-code" })],
        edges: [],
      })
    ).toEqual({ harness: "Claude Code", model: "Harness default" });
  });

  it("should report nothing for a graph without agent steps", () => {
    expect(automationAgentRuntime(null)).toEqual({
      harness: null,
      model: null,
    });
  });
});

describe("automationRunLabel", () => {
  const run = (
    metadata: Record<string, unknown>,
    extra: {
      repo?: string | null;
      source_type?: string;
      source_kind?: "flow" | "manual_retry";
    } = {}
  ) => ({
    id: "9f3a21c4e1b0",
    repo: {
      id: null,
      full_name: extra.repo === undefined ? "acme/web" : extra.repo,
    },
    metadata,
    source_type: extra.source_type ?? "pull_request.opened",
    source_kind: extra.source_kind ?? ("flow" as const),
  });

  it("should name a pull request run by repo, number and title", () => {
    expect(
      automationRunLabel(run({ pr_number: 1308, pr_title: "bump next 16.4.1" }))
    ).toBe("acme/web#1308 bump next 16.4.1");
  });

  it("should read the repo from the PR URL when the run has none", () => {
    expect(
      automationRunLabel(
        run(
          { pr_number: 7, pr_url: "https://github.com/acme/api/pull/7" },
          { repo: null }
        )
      )
    ).toBe("acme/api#7");
  });

  it("should use an issue's number and title", () => {
    expect(
      automationRunLabel(run({ issue_number: 42, issue_title: "Login loops" }))
    ).toBe("acme/web#42 Login loops");
  });

  it("should fall back to the source in words and a short id without a PR", () => {
    expect(automationRunLabel(run({}, { source_type: "schedule" }))).toBe(
      "Schedule · 9f3a21c"
    );
    expect(
      automationRunLabel(
        run({}, { source_type: "schedule", source_kind: "manual_retry" })
      )
    ).toBe("Manual · 9f3a21c");
    expect(automationRunLabel(run({}, { source_type: "slack.mention" }))).toBe(
      "Slack mention · 9f3a21c"
    );
    expect(automationRunLabel(run({}, { source_type: "constructor" }))).toBe(
      "Constructor · 9f3a21c"
    );
  });
});
