import type { FlowNodeVariant } from "./node-presentation";
import {
  flowEdgeKey,
  type FlowGraphPatch,
  type PatchableEdge,
  type PatchableNode,
} from "./graph-patch";

/** Edge classes the canvas styles: proposed edges dashed, dropped ones faded. */
export const PATCH_EDGE_ADDED_CLASS = "flows-edge-patch-added";
export const PATCH_EDGE_REMOVED_CLASS = "flows-edge-patch-removed";
/** Proposed edges get their own ids so they never collide with the draft's. */
export const PATCH_EDGE_ID_PREFIX = "patch:";

/** Canvas state React Flow keeps for a ghost node: selection and its size. */
export type GhostNodeFlags = {
  selected?: boolean;
  measured?: { width?: number; height?: number };
};

export type OverlayNode = PatchableNode & {
  selected?: boolean;
  selectable?: boolean;
  draggable?: boolean;
  deletable?: boolean;
  connectable?: boolean;
  measured?: { width?: number; height?: number };
};

export type OverlayEdge = PatchableEdge & {
  className?: string;
  selectable?: boolean;
  deletable?: boolean;
  focusable?: boolean;
};

function withVariant(data: Record<string, unknown>, variant: FlowNodeVariant) {
  const display =
    data.display && typeof data.display === "object" ? data.display : {};
  return { ...data, display: { ...display, variant } };
}

/**
 * An overlay belongs to the automation it was opened on. When the editor
 * switches automations in place, the other one sees no overlay, so a diff
 * or patch can never be drawn over, accepted into or restored into it.
 */
export function overlayForFlow<T>(
  scoped: { flowId: string; overlay: T } | null,
  flowId: string | null
): T | null {
  return scoped && flowId !== null && scoped.flowId === flowId
    ? scoped.overlay
    : null;
}

export function isPatchEdgeId(id: string) {
  return id.startsWith(PATCH_EDGE_ID_PREFIX);
}

type Box = { x: number; y: number; width: number; height: number };

/** A node that has not been measured yet is taken to be about card-sized. */
const FALLBACK_NODE_SIZE = { width: 240, height: 120 };
const GHOST_CLEARANCE = 24;

function sizeOf(measured: { width?: number; height?: number } | undefined) {
  return {
    width: measured?.width ?? FALLBACK_NODE_SIZE.width,
    height: measured?.height ?? FALLBACK_NODE_SIZE.height,
  };
}

function nodeBox(node: OverlayNode): Box {
  return { ...node.position, ...sizeOf(node.measured) };
}

function overlapsAny(box: Box, others: Box[]) {
  return others.some(
    (other) =>
      box.x < other.x + other.width + GHOST_CLEARANCE &&
      other.x < box.x + box.width + GHOST_CLEARANCE &&
      box.y < other.y + other.height + GHOST_CLEARANCE &&
      other.y < box.y + box.height + GHOST_CLEARANCE
  );
}

/**
 * Where a ghost can sit without covering a node already drawn. A version
 * often puts a different node where the draft has one; both must be seen,
 * so the ghost steps down until it is clear. Only the drawing moves: Restore
 * still uses the version's own positions, because by then the node it
 * covered is gone.
 */
function clearPosition(box: Box, occupied: Box[]) {
  const placed = { ...box };
  while (overlapsAny(placed, occupied)) {
    placed.y += placed.height + GHOST_CLEARANCE;
  }
  occupied.push(placed);
  return { x: placed.x, y: placed.y };
}

/**
 * Draws a patch onto the draft's own nodes and edges. Added nodes and edges
 * join the canvas as ghosts; nodes the patch removes or rewrites stay where
 * they are and carry the `removed` or `changed` variant, with a changed node
 * showing what it would become. Ghosts can be selected (to tune them before
 * accepting) but never dragged, deleted or wired.
 */
export function overlayFlowGraphPatch<
  N extends OverlayNode,
  E extends OverlayEdge,
>({
  nodes,
  edges,
  patch,
  ghostFlags,
  selectable,
}: {
  nodes: N[];
  edges: E[];
  patch: FlowGraphPatch;
  ghostFlags: Record<string, GhostNodeFlags>;
  /** False for a version diff, which is read-only. */
  selectable: boolean;
}): { nodes: Array<N | OverlayNode>; edges: Array<E | OverlayEdge> } {
  const removedIds = new Set(patch.removed.map((node) => node.id));
  const changedById = new Map(
    patch.changed.map(({ after }) => [after.id, after])
  );
  const presentIds = new Set(nodes.map((node) => node.id));
  // A read-only diff locks every draft node, so it cannot be moved, wired or
  // selected (and so edited) while the diff is on screen.
  const lock = selectable
    ? {}
    : { selectable: false, draggable: false, connectable: false };
  const overlaidNodes: Array<N | OverlayNode> = nodes.map((node) => {
    const after = changedById.get(node.id);
    if (after) {
      return {
        ...node,
        type: after.type,
        data: withVariant(
          { ...after.data, display: node.data.display },
          "changed"
        ),
        ...lock,
      };
    }
    if (removedIds.has(node.id)) {
      return {
        ...node,
        data: withVariant(node.data, "removed"),
        ...lock,
      };
    }
    return selectable ? node : { ...node, ...lock };
  });
  const occupied = nodes.map(nodeBox);
  for (const node of patch.added) {
    if (presentIds.has(node.id)) continue;
    const flags = ghostFlags[node.id] ?? {};
    const position = clearPosition(
      { ...node.position, ...sizeOf(flags.measured) },
      occupied
    );
    overlaidNodes.push({
      id: node.id,
      type: node.type,
      position,
      data: withVariant(node.data, "ghost"),
      draggable: false,
      deletable: false,
      connectable: false,
      selectable,
      selected: selectable ? Boolean(flags.selected) : false,
      ...(flags.measured ? { measured: flags.measured } : {}),
    });
  }

  const removedKeys = new Set(patch.removedEdges.map(flowEdgeKey));
  const overlaidEdges: Array<E | OverlayEdge> = edges.map((edge) =>
    removedKeys.has(flowEdgeKey(edge))
      ? { ...edge, className: PATCH_EDGE_REMOVED_CLASS }
      : edge
  );
  const drawnKeys = new Set(edges.map(flowEdgeKey));
  for (const edge of patch.addedEdges) {
    if (drawnKeys.has(flowEdgeKey(edge))) continue;
    overlaidEdges.push({
      id: `${PATCH_EDGE_ID_PREFIX}${edge.id}`,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
      className: PATCH_EDGE_ADDED_CLASS,
      selectable: false,
      deletable: false,
      focusable: false,
    });
  }
  return { nodes: overlaidNodes, edges: overlaidEdges };
}
