import assert from "node:assert/strict";
import test from "node:test";
import {
  selectFlowDraftEdge,
  selectFlowDraftNode,
  straightenSelectedFlowDraftNodes,
} from "../../lib/flows/editor";
import { makeDraft } from "./helpers/flows-editor-fixtures";

test("straightenSelectedFlowDraftNodes aligns selected editable nodes on one horizontal track", () => {
  const draft = {
    ...makeDraft(),
    nodes: makeDraft().nodes.map((node) => ({
      ...node,
      selected: node.id === "agent-a" || node.id === "agent-b",
      position:
        node.id === "agent-a"
          ? { x: 200, y: 40 }
          : node.id === "agent-b"
            ? { x: 420, y: 220 }
            : node.position,
    })),
  };

  const result = straightenSelectedFlowDraftNodes(draft);
  assert.equal(result.changed, true);
  assert.equal(
    result.snapshot.nodes.find((node) => node.id === "agent-a")?.position.y,
    130
  );
  assert.equal(
    result.snapshot.nodes.find((node) => node.id === "agent-b")?.position.y,
    130
  );
});

test("straightenSelectedFlowDraftNodes lines a vertical graph up on one column", () => {
  const column: Record<string, { x: number; y: number }> = {
    start: { x: 0, y: 0 },
    "agent-a": { x: 40, y: 220 },
    "agent-b": { x: -20, y: 440 },
    end: { x: 0, y: 660 },
  };
  const draft = {
    ...makeDraft(),
    nodes: makeDraft().nodes.map((node) => ({
      ...node,
      selected: node.id === "agent-a" || node.id === "agent-b",
      position: column[node.id] ?? node.position,
    })),
  };

  const result = straightenSelectedFlowDraftNodes(draft);
  const position = (id: string) =>
    result.snapshot.nodes.find((node) => node.id === id)?.position;
  assert.equal(result.changed, true);
  // The spine runs down the column, so straightening aligns x and keeps y.
  assert.deepEqual(position("agent-a"), { x: 10, y: 220 });
  assert.deepEqual(position("agent-b"), { x: 10, y: 440 });
});

test("selectFlowDraftNode selects only the target node and clears edge selection", () => {
  const draft = {
    ...makeDraft(),
    edges: makeDraft().edges.map((edge) => ({
      ...edge,
      selected: edge.id === "edge-a-b",
    })),
  };

  const selected = selectFlowDraftNode(draft, "agent-b");
  assert.equal(selected.selectedNodeId, "agent-b");
  assert.equal(
    selected.nodes.find((node) => node.id === "agent-b")?.selected,
    true
  );
  assert.equal(selected.nodes.filter((node) => node.selected).length, 1);
  assert.equal(
    selected.edges.some((edge) => edge.selected),
    false
  );
});

test("selectFlowDraftEdge selects only the target edge and clears node selection", () => {
  const draft = {
    ...makeDraft(),
    selectedNodeId: "agent-a",
    nodes: makeDraft().nodes.map((node) => ({
      ...node,
      selected: node.id === "agent-a",
    })),
  };

  const selected = selectFlowDraftEdge(draft, "edge-a-b");
  assert.equal(selected.selectedNodeId, null);
  assert.equal(
    selected.nodes.some((node) => node.selected),
    false
  );
  assert.equal(
    selected.edges.find((edge) => edge.id === "edge-a-b")?.selected,
    true
  );
  assert.equal(selected.edges.filter((edge) => edge.selected).length, 1);
});
