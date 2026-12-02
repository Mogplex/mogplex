import { describe, expect, it } from "vitest";
import type { FlowGraph, FlowNode } from "@/lib/types";
import { diffFlowGraphs } from "./graph-patch";
import {
  PATCH_EDGE_ADDED_CLASS,
  PATCH_EDGE_REMOVED_CLASS,
  isPatchEdgeId,
  overlayFlowGraphPatch,
  overlayForFlow,
} from "./graph-patch-overlay";

function node(id: string, type: FlowNode["type"], label: string): FlowNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label } } as FlowNode;
}

const base: FlowGraph = {
  nodes: [
    node("start", "start", "PR opened"),
    node("agent-1", "agent", "Reviewer"),
    node("old", "delay", "Wait"),
  ],
  edges: [
    { id: "e1", source: "start", target: "agent-1" },
    { id: "e2", source: "agent-1", target: "old" },
  ],
};
const next: FlowGraph = {
  nodes: [
    node("start", "start", "PR opened"),
    node("agent-1", "agent", "Strict reviewer"),
    node("notify", "action", "Notify"),
  ],
  edges: [
    { id: "e1", source: "start", target: "agent-1" },
    { id: "e2", source: "agent-1", target: "notify" },
  ],
};
const draftNodes = base.nodes.map((n) => ({
  ...n,
  data: { ...n.data, display: { direction: "horizontal" } },
}));

function variantOf(
  nodes: Array<{ id: string; data: Record<string, unknown> }>,
  id: string
) {
  const display = nodes.find((n) => n.id === id)?.data.display as
    | { variant?: string }
    | undefined;
  return display?.variant;
}

describe("overlayFlowGraphPatch", () => {
  it("should add ghosts and mark removed and changed nodes, keeping their render facts", () => {
    const { nodes } = overlayFlowGraphPatch({
      nodes: draftNodes,
      edges: base.edges,
      patch: diffFlowGraphs(base, next),
      ghostFlags: {},
      selectable: true,
    });

    expect(nodes.map((n) => n.id)).toEqual([
      "start",
      "agent-1",
      "old",
      "notify",
    ]);
    expect(variantOf(nodes, "start")).toBeUndefined();
    expect(variantOf(nodes, "agent-1")).toBe("changed");
    expect(nodes[1]?.data.label).toBe("Strict reviewer");
    expect(nodes[1]?.data.display).toMatchObject({ direction: "horizontal" });
    expect(variantOf(nodes, "old")).toBe("removed");
    expect(variantOf(nodes, "notify")).toBe("ghost");
    expect(nodes[3]).toMatchObject({
      draggable: false,
      deletable: false,
      connectable: false,
      selectable: true,
    });
  });

  it("should carry a ghost's selection and measured size, and lock everything in a read-only diff", () => {
    const patch = diffFlowGraphs(base, next);
    const flags = {
      notify: { selected: true, measured: { width: 240, height: 96 } },
    };

    const editable = overlayFlowGraphPatch({
      nodes: draftNodes,
      edges: base.edges,
      patch,
      ghostFlags: flags,
      selectable: true,
    });
    expect(editable.nodes[3]).toMatchObject({
      selected: true,
      measured: { width: 240, height: 96 },
    });

    const readOnly = overlayFlowGraphPatch({
      nodes: draftNodes,
      edges: base.edges,
      patch,
      ghostFlags: flags,
      selectable: false,
    });
    expect(readOnly.nodes[3]).toMatchObject({
      selected: false,
      selectable: false,
    });
    // Every draft node is locked, unchanged ones too, so reading a diff
    // cannot move or select (and so edit) the draft underneath it.
    const locked = { selectable: false, draggable: false, connectable: false };
    expect(readOnly.nodes[0]).toMatchObject(locked);
    expect(readOnly.nodes[1]).toMatchObject(locked);
    expect(readOnly.nodes[2]).toMatchObject(locked);
    expect(editable.nodes[0]).not.toHaveProperty("selectable");
  });

  it("should fade dropped edges and add proposed ones under their own ids", () => {
    const { edges } = overlayFlowGraphPatch({
      nodes: draftNodes,
      edges: base.edges,
      patch: diffFlowGraphs(base, next),
      ghostFlags: {},
      selectable: true,
    });

    expect(edges.find((e) => e.id === "e1")).not.toHaveProperty("className");
    expect(edges.find((e) => e.id === "e2")).toMatchObject({
      className: PATCH_EDGE_REMOVED_CLASS,
    });
    const added = edges.filter((e) => isPatchEdgeId(e.id));
    expect(added).toEqual([
      expect.objectContaining({
        id: "patch:e2",
        source: "agent-1",
        target: "notify",
        className: PATCH_EDGE_ADDED_CLASS,
        selectable: false,
      }),
    ]);
  });

  it("should step a ghost down until it clears the nodes already drawn", () => {
    const patch = diffFlowGraphs(base, next);
    const placed = draftNodes.map((n, index) => ({
      ...n,
      position: { x: index === 2 ? 0 : 1000 * index, y: 0 },
      measured: { width: 200, height: 100 },
    }));

    const { nodes } = overlayFlowGraphPatch({
      nodes: placed,
      edges: base.edges,
      patch,
      ghostFlags: { notify: { measured: { width: 200, height: 100 } } },
      selectable: true,
    });

    // "notify" asks for (0, 0), where the start node and the removed node sit.
    expect(nodes.find((n) => n.id === "notify")?.position).toEqual({
      x: 0,
      y: 124,
    });
    expect(nodes.find((n) => n.id === "old")?.position).toEqual({ x: 0, y: 0 });
  });

  it("should not draw a ghost for a node the draft already has", () => {
    const patch = diffFlowGraphs(base, next);
    const withNotify = [
      ...draftNodes,
      { ...node("notify", "action", "Mine"), data: { label: "Mine" } },
    ];

    const { nodes } = overlayFlowGraphPatch({
      nodes: withNotify,
      edges: base.edges,
      patch,
      ghostFlags: {},
      selectable: true,
    });

    expect(nodes.filter((n) => n.id === "notify")).toHaveLength(1);
    expect(nodes.find((n) => n.id === "notify")?.data.label).toBe("Mine");
  });
});

describe("overlayForFlow", () => {
  it("should hand an overlay only to the automation it was opened on", () => {
    const scoped = { flowId: "flow-1", overlay: { kind: "version" } };

    expect(overlayForFlow(scoped, "flow-1")).toBe(scoped.overlay);
    // Switching automations in place must not carry a diff or patch across.
    expect(overlayForFlow(scoped, "flow-2")).toBeNull();
    expect(overlayForFlow(scoped, null)).toBeNull();
    expect(overlayForFlow(null, "flow-1")).toBeNull();
  });
});
