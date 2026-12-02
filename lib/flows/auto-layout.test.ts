import { describe, expect, it } from "vitest";
import type {
  FlowCanvasEdge,
  FlowCanvasNode,
  FlowDraftSnapshot,
} from "./editor";
import { detectFlowLayoutDirection, layoutFlowDraft } from "./auto-layout";

function node(id: string, type: string, x: number, y: number): FlowCanvasNode {
  return {
    id,
    type,
    position: { x, y },
    data: { label: id },
    measured: { width: 260, height: 120 },
  };
}

function edge(
  source: string,
  target: string,
  sourceHandle?: string
): FlowCanvasEdge {
  return { id: `${source}-${target}`, source, target, sourceHandle };
}

function draft(
  nodes: FlowCanvasNode[],
  edges: FlowCanvasEdge[]
): FlowDraftSnapshot {
  return {
    name: "Flow",
    description: "",
    notes: "",
    nodes,
    edges,
    viewport: { x: 0, y: 0, zoom: 1 },
    selectedNodeId: null,
  };
}

function positions(snapshot: FlowDraftSnapshot) {
  return Object.fromEntries(snapshot.nodes.map((n) => [n.id, n.position]));
}

// A messy diamond: start fans out to a reviewer and an error handler path.
const messy = draft(
  [
    node("start", "start", 40, 400),
    node("agent", "agent", 90, 30),
    node("notify", "action", 700, 10),
    node("end", "end", 300, 500),
    node("handler", "end", 10, 900),
  ],
  [
    edge("start", "agent"),
    edge("agent", "notify"),
    edge("notify", "end"),
    edge("agent", "handler", "error"),
  ]
);

describe("layoutFlowDraft", () => {
  it("should place each layer further right when laying out horizontally", () => {
    const result = layoutFlowDraft(messy, "horizontal");
    const p = positions(result.snapshot);

    expect(result.changed).toBe(true);
    expect(p.start.x).toBeLessThan(p.agent.x);
    expect(p.agent.x).toBeLessThan(p.notify.x);
    expect(p.notify.x).toBeLessThan(p.end.x);
    // The error handler shares the notify layer, below the main path.
    expect(p.handler.x).toBe(p.notify.x);
    expect(p.handler.y).toBeGreaterThan(p.notify.y);
  });

  it("should keep a single chain on one straight line", () => {
    const chain = draft(
      [
        node("a", "start", 0, 0),
        node("b", "agent", 50, 300),
        node("c", "end", 10, 90),
      ],
      [edge("a", "b"), edge("b", "c")]
    );
    const p = positions(layoutFlowDraft(chain, "horizontal").snapshot);
    expect(new Set([p.a.y, p.b.y, p.c.y]).size).toBe(1);
  });

  it("should stack layers downward when laying out vertically", () => {
    const p = positions(layoutFlowDraft(messy, "vertical").snapshot);
    expect(p.start.y).toBeLessThan(p.agent.y);
    expect(p.agent.y).toBeLessThan(p.notify.y);
    expect(p.notify.y).toBeLessThan(p.end.y);
    expect(p.handler.y).toBe(p.notify.y);
  });

  it("should keep the graph's top-left corner where it was", () => {
    const p = positions(layoutFlowDraft(messy, "horizontal").snapshot);
    const xs = Object.values(p).map((point) => point.x);
    const ys = Object.values(p).map((point) => point.y);
    expect(Math.min(...xs)).toBe(10);
    expect(Math.min(...ys)).toBe(10);
  });

  it("should keep the user's sibling order and direction when tidying", () => {
    const vertical = draft(
      [
        node("start", "start", 0, 0),
        node("right", "agent", 200, 400),
        node("left", "agent", -200, 420),
      ],
      [edge("start", "right"), edge("start", "left")]
    );
    const p = positions(layoutFlowDraft(vertical, "tidy").snapshot);
    expect(p.left.y).toBe(p.right.y);
    expect(p.left.x).toBeLessThan(p.right.x);
    expect(p.start.y).toBeLessThan(p.left.y);
  });

  it("should lay out a graph with a cycle without looping forever", () => {
    const cyclic = draft(
      [
        node("a", "start", 0, 0),
        node("b", "agent", 0, 0),
        node("c", "agent", 0, 0),
      ],
      [edge("a", "b"), edge("b", "c"), edge("c", "b")]
    );
    const p = positions(layoutFlowDraft(cyclic, "horizontal").snapshot);
    expect(p.a.x).toBeLessThan(p.b.x);
    expect(p.b.x).toBeLessThan(p.c.x);
  });

  it("should report no change when the graph is already laid out", () => {
    const once = layoutFlowDraft(messy, "horizontal").snapshot;
    const twice = layoutFlowDraft(once, "horizontal");
    expect(twice.changed).toBe(false);
    expect(twice.snapshot).toBe(once);
  });

  it("should leave an empty graph alone", () => {
    const empty = draft([], []);
    expect(layoutFlowDraft(empty, "tidy")).toEqual({
      snapshot: empty,
      changed: false,
    });
  });
});

describe("detectFlowLayoutDirection", () => {
  it("should read a graph whose edges run downward as vertical", () => {
    expect(
      detectFlowLayoutDirection(
        [node("a", "start", 0, 0), node("b", "end", 20, 300)],
        [edge("a", "b")]
      )
    ).toBe("vertical");
  });

  it("should default to horizontal without edges", () => {
    expect(detectFlowLayoutDirection([node("a", "start", 0, 0)], [])).toBe(
      "horizontal"
    );
  });
});
