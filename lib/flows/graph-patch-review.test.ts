import { describe, expect, it } from "vitest";
import type { FlowNode } from "@/lib/types";
import { EMPTY_FLOW_GRAPH_PATCH, type FlowGraphPatch } from "./graph-patch";
import {
  checkPatchConnections,
  estimatePatchCostDelta,
  formatPatchCostDelta,
} from "./graph-patch-review";

function node(
  id: string,
  type: FlowNode["type"],
  data: Record<string, unknown>
): FlowNode {
  return { id, type, position: { x: 0, y: 0 }, data } as FlowNode;
}

function patchOf(overrides: Partial<FlowGraphPatch>): FlowGraphPatch {
  return { ...EMPTY_FLOW_GRAPH_PATCH, ...overrides };
}

const agent = (id: string) => node(id, "agent", { label: id, agentId: "a-1" });
const slack = (id: string, teamId: string) =>
  node(id, "action", {
    label: id,
    operation: "slack.send_message",
    teamId,
    channelId: "C1",
    message: "hi",
  });
const comment = (id: string) =>
  node(id, "action", {
    label: id,
    operation: "github.post_comment",
    targetNumber: null,
    body: "hi",
  });

describe("estimatePatchCostDelta", () => {
  it("should price each added agent at the draft's average cost per agent", () => {
    const patch = patchOf({ added: [agent("a"), agent("b")] });

    expect(
      estimatePatchCostDelta({
        patch,
        averageRunCostUsd: 0.18,
        draftAgentCount: 3,
      })
    ).toBeCloseTo(0.12);
  });

  it("should subtract removed agents", () => {
    const patch = patchOf({ removed: [agent("a")] });

    expect(
      estimatePatchCostDelta({
        patch,
        averageRunCostUsd: 0.2,
        draftAgentCount: 2,
      })
    ).toBeCloseTo(-0.1);
  });

  it("should add nothing for nodes that call no model, with or without run history", () => {
    const patch = patchOf({
      added: [slack("n", "T1"), node("end", "end", { label: "Failed" })],
    });

    expect(
      estimatePatchCostDelta({
        patch,
        averageRunCostUsd: null,
        draftAgentCount: 1,
      })
    ).toBe(0);
  });

  it("should be unknown when agents change but there is no run history to price them", () => {
    const patch = patchOf({ added: [agent("a")] });

    expect(
      estimatePatchCostDelta({
        patch,
        averageRunCostUsd: null,
        draftAgentCount: 1,
      })
    ).toBeNull();
    expect(
      estimatePatchCostDelta({
        patch,
        averageRunCostUsd: 0.1,
        draftAgentCount: 0,
      })
    ).toBeNull();
  });
});

describe("formatPatchCostDelta", () => {
  it("should sign the delta and say when it is unknown", () => {
    expect(formatPatchCostDelta(0.06)).toBe("~+$0.06 / run");
    expect(formatPatchCostDelta(-0.06)).toBe("~−$0.06 / run");
    expect(formatPatchCostDelta(0.004)).toBe("~+<$0.01 / run");
    expect(formatPatchCostDelta(0)).toBe("no cost change");
    expect(formatPatchCostDelta(null)).toBe("cost / run unknown");
  });
});

describe("checkPatchConnections", () => {
  it("should pass a Slack node whose workspace is connected and fail one whose is not", () => {
    const connected = { slackTeamIds: ["T1"], githubConnected: true };

    expect(
      checkPatchConnections(patchOf({ added: [slack("n", "T1")] }), connected)
    ).toEqual([
      { provider: "slack", label: "Slack", ok: true, nodeIds: ["n"] },
    ]);
    expect(
      checkPatchConnections(
        patchOf({ added: [slack("n", "T1"), slack("m", "T9")] }),
        connected
      )
    ).toEqual([
      { provider: "slack", label: "Slack", ok: false, nodeIds: ["n", "m"] },
    ]);
  });

  it("should accept any connected workspace for a Slack node that has not picked one", () => {
    const patch = patchOf({ added: [slack("n", "")] });

    expect(
      checkPatchConnections(patch, {
        slackTeamIds: ["T1"],
        githubConnected: false,
      })[0]?.ok
    ).toBe(true);
    expect(
      checkPatchConnections(patch, {
        slackTeamIds: [],
        githubConnected: false,
      })[0]?.ok
    ).toBe(false);
  });

  it("should check GitHub for GitHub actions, including changed nodes, and ignore nodes that need nothing", () => {
    const patch = patchOf({
      added: [agent("a")],
      changed: [{ before: agent("c"), after: comment("c") }],
    });

    expect(
      checkPatchConnections(patch, { slackTeamIds: [], githubConnected: false })
    ).toEqual([
      { provider: "github", label: "GitHub", ok: false, nodeIds: ["c"] },
    ]);
    expect(
      checkPatchConnections(patchOf({ added: [agent("a")] }), {
        slackTeamIds: [],
        githubConnected: false,
      })
    ).toEqual([]);
  });

  it("should check the workspace of a Slack mention trigger", () => {
    const trigger = node("start", "start", {
      label: "Mention",
      event: "slack_mention",
      slackTeamId: "T2",
    });

    expect(
      checkPatchConnections(patchOf({ added: [trigger] }), {
        slackTeamIds: ["T1"],
        githubConnected: true,
      })[0]?.ok
    ).toBe(false);
  });
});
