import { detectFlowLayoutDirection, layoutFlowDraft } from "./auto-layout";
import type { FlowCanvasNode, FlowDraftSnapshot } from "./editor";
import { applyFlowGraphPatch, type FlowGraphPatch } from "./graph-patch";

export type NodePositions = Map<string, { x: number; y: number }>;

type MeasuredSizes = Record<
  string,
  { width?: number; height?: number } | undefined
>;

/** Whether a node's stored position can be drawn as it is. */
export function hasUsablePosition(node: { position?: unknown }) {
  const position = node.position as { x?: unknown; y?: unknown } | undefined;
  return (
    typeof position?.x === "number" &&
    Number.isFinite(position.x) &&
    typeof position.y === "number" &&
    Number.isFinite(position.y)
  );
}

function minCorner(points: Array<{ x: number; y: number }>) {
  let x = Number.POSITIVE_INFINITY;
  let y = Number.POSITIVE_INFINITY;
  for (const point of points) {
    x = Math.min(x, point.x);
    y = Math.min(y, point.y);
  }
  return { x, y };
}

/**
 * Where every node of the patched draft sits once the editor's Tidy pass has
 * laid it out. A patch that inserts nodes before End would otherwise put them
 * wherever the proposal said, often past End, so the graph flows backwards.
 * Tidy keeps the draft's direction and sibling order and moves existing nodes
 * only as much as it would on its own; the draft keeps its top-left corner,
 * so the canvas does not jump. Nodes the patch removes are not laid out.
 */
export function layoutPatchedDraft(
  draft: FlowDraftSnapshot,
  patch: FlowGraphPatch,
  sizes: MeasuredSizes
): NodePositions {
  const patched = applyFlowGraphPatch(
    { nodes: draft.nodes, edges: draft.edges },
    patch
  );
  const nodes: FlowCanvasNode[] = patched.nodes.map((node) => {
    const measured = sizes[node.id];
    return {
      ...node,
      position: hasUsablePosition(node) ? node.position : { x: 0, y: 0 },
      ...(measured ? { measured } : {}),
    };
  });
  const { snapshot } = layoutFlowDraft(
    { ...draft, nodes, edges: patched.edges },
    "tidy",
    { direction: detectFlowLayoutDirection(draft.nodes, draft.edges) }
  );

  // Anchor on the draft nodes the patch keeps, not on where ghosts were asked to go.
  const laidOut = new Map(snapshot.nodes.map((node) => [node.id, node]));
  const kept = draft.nodes.filter((node) => laidOut.has(node.id));
  const before = minCorner(kept.map((node) => node.position));
  const after = minCorner(
    kept.flatMap((node) => laidOut.get(node.id)?.position ?? [])
  );
  const dx = Number.isFinite(before.x) ? before.x - after.x : 0;
  const dy = Number.isFinite(before.y) ? before.y - after.y : 0;

  return new Map(
    snapshot.nodes.map((node) => [
      node.id,
      { x: node.position.x + dx, y: node.position.y + dy },
    ])
  );
}

/** Nodes moved to the positions a layout gave them; others stay put. */
export function placeNodes<N extends { id: string; position: unknown }>(
  nodes: N[],
  positions: NodePositions | null
): N[] {
  if (!positions) return nodes;
  return nodes.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
}
