import { describe, expect, it } from "vitest";
import type { FlowEdge, FlowGraph, FlowNode } from "@/lib/types";
import {
  applyFlowGraphPatch,
  describeFlowGraphPatch,
  diffFlowGraphs,
  flowGraphLayoutDiffers,
  isEmptyFlowGraphPatch,
  summarizeFlowGraphPatch,
} from "./graph-patch";

function node(
  id: string,
  type: FlowNode["type"],
  data: Record<string, unknown>,
  x = 0
): FlowNode {
  return { id, type, position: { x, y: 0 }, data } as FlowNode;
}

function edge(
  id: string,
  source: string,
  target: string,
  sourceHandle?: string
): FlowEdge {
  return { id, source, target, ...(sourceHandle ? { sourceHandle } : {}) };
}

function graph(nodes: FlowNode[], edges: FlowEdge[]): FlowGraph {
  return { nodes, edges, viewport: { x: 0, y: 0, zoom: 1 } };
}

const start = node("start", "start", {
  label: "PR opened",
  event: "pr_opened",
});
const agent = node(
  "agent-1",
  "agent",
  { label: "Reviewer", agentId: "a-1" },
  300
);
const end = node("end", "end", { label: "Done" }, 600);
const base = graph(
  [start, agent, end],
  [edge("e1", "start", "agent-1"), edge("e2", "agent-1", "end")]
);

const notify = node("notify", "action", {
  label: "Notify #ops",
  operation: "slack.send_message",
  teamId: "T1",
  channelId: "C1",
  channelName: "ops",
  message: "failed",
});
const failed = node("failed", "end", { label: "Failed" }, 900);
const proposed = graph(
  [
    start,
    { ...agent, data: { ...agent.data, label: "Strict reviewer" } } as FlowNode,
    end,
    notify,
    failed,
  ],
  [
    edge("e1", "start", "agent-1"),
    edge("e2", "agent-1", "end"),
    edge("x-9", "agent-1", "notify", "error"),
    edge("x-10", "notify", "failed"),
  ]
);

describe("diffFlowGraphs", () => {
  it("should report added, changed and removed nodes and edges", () => {
    const patch = diffFlowGraphs(base, proposed);

    expect(patch.added.map((n) => n.id)).toEqual(["notify", "failed"]);
    expect(patch.changed.map(({ after }) => after.data.label)).toEqual([
      "Strict reviewer",
    ]);
    expect(patch.removed).toEqual([]);
    expect(patch.addedEdges.map((e) => `${e.source}>${e.target}`)).toEqual([
      "agent-1>notify",
      "notify>failed",
    ]);
    expect(patch.removedEdges).toEqual([]);

    const reverse = diffFlowGraphs(proposed, base);
    expect(reverse.removed.map((n) => n.id)).toEqual(["notify", "failed"]);
    expect(reverse.removedEdges).toHaveLength(2);
  });

  it("should ignore moved nodes, renamed edge ids, key order and render-only display", () => {
    const moved = graph(
      [
        { ...start, position: { x: 50, y: 80 } },
        node(
          "agent-1",
          "agent",
          { agentId: "a-1", label: "Reviewer", display: { variant: "ghost" } },
          300
        ),
        end,
      ],
      [edge("other-1", "start", "agent-1"), edge("other-2", "agent-1", "end")]
    );

    expect(isEmptyFlowGraphPatch(diffFlowGraphs(base, moved))).toBe(true);
  });

  it("should treat a type change on the same id as a change", () => {
    const retyped = graph(
      [
        start,
        node("agent-1", "delay", {
          label: "Wait",
          duration: 1,
          unit: "minutes",
        }),
        end,
      ],
      base.edges
    );

    expect(diffFlowGraphs(base, retyped).changed).toHaveLength(1);
  });
});

describe("applyFlowGraphPatch", () => {
  it("should turn the base into the proposal", () => {
    const patch = diffFlowGraphs(base, proposed);

    const result = applyFlowGraphPatch(base, patch);

    const applied = graph(
      result.nodes as FlowNode[],
      result.edges as FlowEdge[]
    );
    expect(isEmptyFlowGraphPatch(diffFlowGraphs(proposed, applied))).toBe(true);
  });

  it("should keep edits made to the draft after the patch was drawn", () => {
    const patch = diffFlowGraphs(base, proposed);
    const edited = graph(
      [
        ...base.nodes,
        node("note", "delay", {
          label: "Cool off",
          duration: 5,
          unit: "minutes",
        }),
      ],
      [...base.edges, edge("e3", "end", "note")]
    );

    const result = applyFlowGraphPatch(edited, patch);

    expect(result.nodes.map((n) => n.id)).toEqual([
      "start",
      "agent-1",
      "end",
      "note",
      "notify",
      "failed",
    ]);
    expect(result.edges.some((e) => e.id === "e3")).toBe(true);
  });

  it("should keep a changed node where the user put it", () => {
    const patch = diffFlowGraphs(base, proposed);
    const moved = graph(
      [start, { ...agent, position: { x: 999, y: 42 } }, end],
      base.edges
    );

    const result = applyFlowGraphPatch(moved, patch);

    const changed = result.nodes.find((n) => n.id === "agent-1");
    expect(changed?.position).toEqual({ x: 999, y: 42 });
    expect(changed?.data.label).toBe("Strict reviewer");
  });

  it("should drop removed nodes with their edges and skip edges whose ends are gone", () => {
    const patch = diffFlowGraphs(proposed, base);

    const result = applyFlowGraphPatch(proposed, patch);
    expect(result.nodes.map((n) => n.id)).toEqual(["start", "agent-1", "end"]);
    expect(result.edges.map((e) => e.id)).toEqual(["e1", "e2"]);

    const orphanEdge = applyFlowGraphPatch(
      graph([start], []),
      diffFlowGraphs(base, proposed)
    );
    expect(orphanEdge.edges.some((e) => e.source === "agent-1")).toBe(false);
  });

  it("should not duplicate a connection that already exists or reuse a taken edge id", () => {
    const patch = diffFlowGraphs(base, proposed);
    const already = graph(
      [...base.nodes, notify],
      [
        ...base.edges,
        edge("x-10", "agent-1", "end", "error"),
        edge("dup", "agent-1", "notify", "error"),
      ]
    );

    const result = applyFlowGraphPatch(already, patch);

    expect(
      result.edges.filter(
        (e) => e.source === "agent-1" && e.target === "notify"
      )
    ).toHaveLength(1);
    const ids = result.edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("x-10-2");
  });
});

describe("describeFlowGraphPatch", () => {
  it("should list additions with where they attach, then changes, then removals", () => {
    const patch = diffFlowGraphs(base, proposed);

    expect(describeFlowGraphPatch(patch, { base, next: proposed })).toEqual([
      {
        nodeId: "notify",
        kind: "added",
        label: "Notify #ops",
        context: "on error of Reviewer",
      },
      {
        nodeId: "failed",
        kind: "added",
        label: "Failed",
        context: "after Notify #ops",
      },
      {
        nodeId: "agent-1",
        kind: "changed",
        label: "Reviewer",
        context: null,
      },
    ]);
    expect(
      describeFlowGraphPatch(diffFlowGraphs(proposed, base), {
        base: proposed,
        next: base,
      }).map((change) => `${change.kind}:${change.label}`)
    ).toEqual([
      "changed:Strict reviewer",
      "removed:Notify #ops",
      "removed:Failed",
    ]);
  });

  it("should fall back to the node type when a node has no label", () => {
    const unlabeled = graph(
      [...base.nodes, node("wait", "delay", { duration: 1, unit: "minutes" })],
      base.edges
    );

    expect(
      describeFlowGraphPatch(diffFlowGraphs(base, unlabeled), {
        base,
        next: unlabeled,
      })[0]?.label
    ).toBe("Wait");
  });
});

describe("summarizeFlowGraphPatch", () => {
  it("should count each kind of change and leave out the zeros", () => {
    expect(summarizeFlowGraphPatch(diffFlowGraphs(base, proposed))).toEqual([
      "+2 nodes",
      "~1 node",
      "+2 edges",
    ]);
    expect(summarizeFlowGraphPatch(diffFlowGraphs(proposed, base))).toEqual([
      "~1 node",
      "−2 nodes",
      "−2 edges",
    ]);
    expect(summarizeFlowGraphPatch(diffFlowGraphs(base, base))).toEqual([]);
  });
});

describe("flowGraphLayoutDiffers", () => {
  it("should notice a node moved where the diff sees no change", () => {
    const moved: FlowGraph = {
      ...base,
      nodes: base.nodes.map((n, index) =>
        index === 0 ? { ...n, position: { x: 999, y: 40 } } : n
      ),
    };

    expect(isEmptyFlowGraphPatch(diffFlowGraphs(base, moved))).toBe(true);
    expect(flowGraphLayoutDiffers(base, moved)).toBe(true);
    expect(flowGraphLayoutDiffers(base, base)).toBe(false);
  });
});
