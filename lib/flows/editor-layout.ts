import type { FlowCanvasNode, FlowDraftSnapshot } from "./editor";
import type { FlowNodeType } from "@/lib/types";
import { detectFlowLayoutDirection } from "./auto-layout";

const STRUCTURAL_NODE_TYPES = new Set<FlowNodeType>(["start", "end"]);

function editableNode(node: FlowCanvasNode) {
  return !STRUCTURAL_NODE_TYPES.has(node.type as FlowNodeType);
}

/**
 * Line the selection (or every editable node) up across the flow direction:
 * on one row in a horizontal graph, on one column in a vertical one.
 */
export function straightenSelectedFlowDraftNodes(snapshot: FlowDraftSnapshot) {
  const selectedNodes = snapshot.nodes.filter(
    (node) => editableNode(node) && node.selected
  );
  const targetNodes =
    selectedNodes.length > 1
      ? selectedNodes
      : snapshot.nodes.filter((node) => editableNode(node));

  if (targetNodes.length <= 1) {
    return { snapshot, changed: false };
  }

  const targetIds = new Set(targetNodes.map((node) => node.id));
  const axis =
    detectFlowLayoutDirection(snapshot.nodes, snapshot.edges) === "vertical"
      ? "x"
      : "y";
  const baseline = Math.round(
    targetNodes.reduce((sum, node) => sum + node.position[axis], 0) /
      targetNodes.length
  );

  return {
    changed: true,
    snapshot: {
      ...snapshot,
      nodes: snapshot.nodes.map((node) =>
        targetIds.has(node.id)
          ? { ...node, position: { ...node.position, [axis]: baseline } }
          : node
      ),
    },
  };
}
