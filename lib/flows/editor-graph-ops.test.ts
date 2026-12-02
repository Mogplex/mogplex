import { describe, expect, it } from "vitest";
import type {
  FlowCanvasEdge,
  FlowCanvasNode,
  FlowDraftSnapshot,
} from "./editor";
import { deleteSelectedFlowDraftItems } from "./editor";
import {
  appendFlowDraftNode,
  nudgeSelectedFlowDraftNodes,
  primarySourceHandle,
  spliceFlowDraftNodeOnEdge,
} from "./editor-append";

let counter = 0;
const idFactory = () => `n${(counter += 1)}`;

function node(id: string, type: string, selected = false): FlowCanvasNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label: id }, selected };
}

function edge(
  source: string,
  target: string,
  sourceHandle?: string
): FlowCanvasEdge {
  return {
    id: `${source}-${target}${sourceHandle ? `-${sourceHandle}` : ""}`,
    source,
    target,
    sourceHandle,
  };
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
    selectedNodeId: nodes.find((n) => n.selected)?.id ?? null,
  };
}

function links(snapshot: FlowDraftSnapshot) {
  return snapshot.edges
    .map(
      (e) =>
        `${e.source}${e.sourceHandle ? `:${e.sourceHandle}` : ""}>${e.target}`
    )
    .sort();
}

describe("deleteSelectedFlowDraftItems edge healing", () => {
  it("should reconnect a deleted node's neighbours", () => {
    const snapshot = draft(
      [node("start", "start"), node("a", "agent", true), node("end", "end")],
      [edge("start", "a"), edge("a", "end")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([
      "start>end",
    ]);
  });

  it("should heal across a run of deleted nodes", () => {
    const snapshot = draft(
      [
        node("start", "start"),
        node("a", "agent", true),
        node("b", "agent", true),
        node("end", "end"),
      ],
      [edge("start", "a"), edge("a", "b"), edge("b", "end")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([
      "start>end",
    ]);
  });

  it("should keep the incoming branch handle when it heals", () => {
    const snapshot = draft(
      [node("if", "condition"), node("a", "agent", true), node("end", "end")],
      [edge("if", "a", "true"), edge("a", "end")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([
      "if:true>end",
    ]);
  });

  it("should not route the main path into the deleted node's error handler", () => {
    const snapshot = draft(
      [
        node("start", "start"),
        node("a", "agent", true),
        node("handler", "end"),
      ],
      [edge("start", "a"), edge("a", "handler", "error")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([]);
  });

  it("should leave a fan-out open rather than guess a target", () => {
    const snapshot = draft(
      [
        node("start", "start"),
        node("p", "parallel", true),
        node("x", "agent"),
        node("y", "agent"),
      ],
      [edge("start", "p"), edge("p", "x"), edge("p", "y")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([]);
  });

  it("should not duplicate an edge that already exists", () => {
    const snapshot = draft(
      [node("start", "start"), node("a", "agent", true), node("end", "end")],
      [edge("start", "a"), edge("a", "end"), edge("start", "end")]
    );
    expect(links(deleteSelectedFlowDraftItems(snapshot).snapshot)).toEqual([
      "start>end",
    ]);
  });
});

describe("appendFlowDraftNode", () => {
  it("should splice into the outgoing edge when the path continues", () => {
    const snapshot = draft(
      [node("start", "start", true), node("end", "end")],
      [edge("start", "end")]
    );
    const result = appendFlowDraftNode(snapshot, "start", "agent", {
      port: "primary",
      idFactory,
    });
    const inserted = result.snapshot.selectedNodeId;
    expect(result.changed).toBe(true);
    expect(links(result.snapshot)).toEqual(
      [`${inserted}>end`, `start>${inserted}`].sort()
    );
  });

  it("should append and connect when nothing is downstream", () => {
    const snapshot = draft([node("a", "agent", true)], []);
    const result = appendFlowDraftNode(snapshot, "a", "delay", {
      port: "primary",
      idFactory,
    });
    const inserted = result.snapshot.nodes.find(
      (n) => n.id === result.snapshot.selectedNodeId
    );
    expect(inserted?.type).toBe("delay");
    expect(inserted?.position.x).toBeGreaterThan(0);
    expect(links(result.snapshot)).toEqual([`a>${inserted?.id}`]);
  });

  it("should add an error handler on the error port", () => {
    const snapshot = draft(
      [node("a", "agent", true), node("end", "end")],
      [edge("a", "end")]
    );
    const result = appendFlowDraftNode(snapshot, "a", "action", {
      port: "error",
      operation: "slack.send_message",
      idFactory,
    });
    const inserted = result.snapshot.selectedNodeId;
    expect(links(result.snapshot)).toEqual(
      [`a:error>${inserted}`, "a>end"].sort()
    );
  });

  it("should refuse to add a second error handler or one on an End node", () => {
    const withHandler = draft(
      [node("a", "agent", true), node("h", "end")],
      [edge("a", "h", "error")]
    );
    expect(
      appendFlowDraftNode(withHandler, "a", "agent", { port: "error" }).changed
    ).toBe(false);
    expect(
      appendFlowDraftNode(withHandler, "h", "agent", { port: "primary" })
        .changed
    ).toBe(false);
    expect(
      appendFlowDraftNode(withHandler, "missing", "agent", { port: "primary" })
        .changed
    ).toBe(false);
  });
});

describe("spliceFlowDraftNodeOnEdge", () => {
  const at = (n: FlowCanvasNode, x: number, y = 0) => ({
    ...n,
    position: { x, y },
  });

  it("should place the node one step after the source and push the rest of the path along", () => {
    const snapshot = draft(
      [
        at(node("start", "start"), 0),
        at(node("a", "agent"), 350),
        at(node("end", "end"), 700),
        at(node("side", "agent"), 0, 400),
      ],
      [edge("start", "a"), edge("a", "end")]
    );
    const result = spliceFlowDraftNodeOnEdge(snapshot, "start-a", "delay", {
      idFactory,
    });
    const x = (id: string) =>
      result.snapshot.nodes.find((n) => n.id === id)?.position.x;
    const inserted = result.snapshot.selectedNodeId ?? "";
    // One layer step (a 232px card and a 96px gap) after the source.
    expect(x(inserted)).toBe(328);
    // Downstream nodes move by the room the new node needs; others stay.
    expect(x("a")).toBe(656);
    expect(x("end")).toBe(1006);
    expect(x("side")).toBe(0);
    expect(x("start")).toBe(0);
  });

  it("should leave the path alone when there is already room", () => {
    const snapshot = draft(
      [at(node("start", "start"), 0), at(node("end", "end"), 900)],
      [edge("start", "end")]
    );
    const result = spliceFlowDraftNodeOnEdge(snapshot, "start-end", "agent", {
      idFactory,
    });
    expect(result.snapshot.nodes.find((n) => n.id === "end")?.position.x).toBe(
      900
    );
  });

  it("should stop at a cycle back to the source", () => {
    const snapshot = draft(
      [at(node("a", "agent"), 0), at(node("b", "agent"), 350)],
      [edge("a", "b"), edge("b", "a")]
    );
    const result = spliceFlowDraftNodeOnEdge(snapshot, "a-b", "delay", {
      idFactory,
    });
    expect(result.snapshot.nodes.find((n) => n.id === "a")?.position.x).toBe(0);
    expect(result.snapshot.nodes.find((n) => n.id === "b")?.position.x).toBe(
      656
    );
  });
});

describe("primarySourceHandle", () => {
  it("should use then for a condition and the default handle elsewhere", () => {
    expect(primarySourceHandle(node("if", "condition"))).toEqual({
      handle: "true",
    });
    expect(primarySourceHandle(node("a", "agent"))).toEqual({ handle: null });
    expect(primarySourceHandle(node("end", "end"))).toBeNull();
  });
});

describe("nudgeSelectedFlowDraftNodes", () => {
  it("should move only the selected nodes", () => {
    const snapshot = draft([node("a", "agent", true), node("b", "agent")], []);
    const result = nudgeSelectedFlowDraftNodes(snapshot, { x: 10, y: -10 });
    expect(result.snapshot.nodes.map((n) => n.position)).toEqual([
      { x: 10, y: -10 },
      { x: 0, y: 0 },
    ]);
  });

  it("should report no change without a selection", () => {
    const snapshot = draft([node("a", "agent")], []);
    expect(nudgeSelectedFlowDraftNodes(snapshot, { x: 10, y: 0 }).changed).toBe(
      false
    );
  });
});
