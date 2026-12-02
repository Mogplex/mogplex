import { describe, expect, it } from "vitest";
import type { FlowCanvasNode, FlowDraftSnapshot } from "./editor";
import { diffFlowGraphs } from "./graph-patch";
import {
  hasUsablePosition,
  layoutPatchedDraft,
  placeNodes,
} from "./graph-patch-layout";
import type { FlowGraph, FlowNode } from "@/lib/types";

const SIZE = { width: 200, height: 100 };

function node(id: string, type: string, x: number, y: number): FlowNode {
  return {
    id,
    type,
    position: { x, y },
    data: { label: id },
  } as FlowNode;
}

const base: FlowGraph = {
  nodes: [
    node("start", "start", 0, 0),
    node("agent", "agent", 300, 0),
    node("end", "end", 600, 0),
  ],
  edges: [
    { id: "e1", source: "start", target: "agent" },
    { id: "e2", source: "agent", target: "end" },
  ],
};

function draftOf(graph: FlowGraph): FlowDraftSnapshot {
  return {
    name: "Flow",
    description: "",
    notes: "",
    nodes: graph.nodes.map(
      (n): FlowCanvasNode => ({ ...n, data: { ...n.data }, measured: SIZE })
    ),
    edges: graph.edges.map((edge) => ({ ...edge })),
    viewport: { x: 0, y: 0, zoom: 1 },
    selectedNodeId: null,
  };
}

describe("layoutPatchedDraft", () => {
  it("should place nodes inserted between an agent and End left to right along the path", () => {
    // The proposal drops both new nodes past End, as an assistant often does.
    const next: FlowGraph = {
      nodes: [
        ...base.nodes,
        node("notify", "action", 600, 200),
        node("label", "action", 900, 200),
      ],
      edges: [
        { id: "e1", source: "start", target: "agent" },
        { id: "e3", source: "agent", target: "notify" },
        { id: "e4", source: "notify", target: "label" },
        { id: "e5", source: "label", target: "end" },
      ],
    };

    const positions = layoutPatchedDraft(
      draftOf(base),
      diffFlowGraphs(base, next),
      { notify: SIZE, label: SIZE }
    );

    const path = ["start", "agent", "notify", "label", "end"].map(
      (id) => positions.get(id)?.x ?? Number.NaN
    );
    for (let index = 1; index < path.length; index += 1) {
      expect(path[index]).toBeGreaterThan(path[index - 1] ?? Infinity);
    }
  });

  it("should keep the draft's top-left corner where it was", () => {
    const shifted: FlowGraph = {
      ...base,
      nodes: base.nodes.map((n) => ({
        ...n,
        position: { x: n.position.x + 500, y: n.position.y + 300 },
      })),
    };
    const next: FlowGraph = {
      nodes: [...shifted.nodes, node("notify", "action", -900, -900)],
      edges: [...shifted.edges, { id: "e3", source: "end", target: "notify" }],
    };

    const positions = layoutPatchedDraft(
      draftOf(shifted),
      diffFlowGraphs(shifted, next),
      {}
    );

    expect(positions.get("start")).toEqual({ x: 500, y: 300 });
  });

  it("should lay out a node the proposal gave no usable position", () => {
    const broken = {
      ...node("notify", "action", 0, 0),
      position: { x: Number.NaN, y: 0 },
    } as FlowNode;
    const next: FlowGraph = {
      nodes: [...base.nodes, broken],
      edges: [...base.edges, { id: "e3", source: "end", target: "notify" }],
    };

    const positions = layoutPatchedDraft(
      draftOf(base),
      diffFlowGraphs(base, next),
      {}
    );

    expect(hasUsablePosition(broken)).toBe(false);
    expect(Number.isFinite(positions.get("notify")?.x)).toBe(true);
    expect(positions.get("notify")?.x).toBeGreaterThan(
      positions.get("end")?.x ?? Infinity
    );
  });
});

describe("placeNodes", () => {
  it("should move only the nodes a layout placed", () => {
    const nodes = [node("a", "start", 1, 1), node("b", "end", 2, 2)];

    const placed = placeNodes(nodes, new Map([["a", { x: 9, y: 9 }]]));

    expect(placed.map((n) => n.position)).toEqual([
      { x: 9, y: 9 },
      { x: 2, y: 2 },
    ]);
    expect(placeNodes(nodes, null)).toBe(nodes);
  });
});
