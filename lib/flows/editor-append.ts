import type {
  FlowCanvasEdge,
  FlowCanvasNode,
  FlowDraftSnapshot,
} from "./editor";
import { insertFlowDraftNode, insertFlowDraftNodeOnEdge } from "./editor";
import { classifyBranchRows } from "./classify-branches";
import { CONDITION_HANDLE_IDS, FAILURE_HANDLE_ID } from "./graph-helpers";
import { detectFlowLayoutDirection, FLOW_LAYER_STEP } from "./auto-layout";
import type {
  FlowActionOperation,
  FlowAgentNodeRole,
  FlowClassifyNodeData,
} from "@/lib/types";

/** Node types that can be spliced into a path, matching the edge-insert menu. */
export type FlowInsertableNodeType =
  | "agent"
  | "action"
  | "delay"
  | "await_event"
  | "set_variable"
  | "transform";

/** Which port of the anchor node the new node hangs off. */
export type FlowAppendPort = "primary" | "error";

export type FlowAppendOptions = {
  port: FlowAppendPort;
  operation?: FlowActionOperation;
  label?: string | null;
  agentId?: string | null;
  role?: FlowAgentNodeRole;
  idFactory?: () => string;
};

/** How far below (or beside, when vertical) the anchor an error handler sits. */
const ERROR_BRANCH_OFFSET = 180;

/**
 * The handle a node's main path leaves by: then for a condition, the first
 * answer for a classify, the default handle otherwise. End has none.
 */
export function primarySourceHandle(
  node: FlowCanvasNode
): { handle: string | null } | null {
  switch (node.type) {
    case "end":
      return null;
    case "condition":
      return { handle: CONDITION_HANDLE_IDS.true };
    case "classify": {
      const [first] = classifyBranchRows(node.data as FlowClassifyNodeData);
      return { handle: first?.handleId ?? null };
    }
    default:
      return { handle: null };
  }
}

/** Whether a node exposes the error port that error handlers attach to. */
export function nodeHasErrorPort(node: FlowCanvasNode) {
  return !["start", "end", "condition", "parallel", "join"].includes(
    node.type ?? ""
  );
}

function outgoingFrom(
  edges: FlowCanvasEdge[],
  nodeId: string,
  handle: string | null
) {
  return edges.find(
    (edge) => edge.source === nodeId && (edge.sourceHandle ?? null) === handle
  );
}

/**
 * Insert a node after `anchorId`. On the main port this splices into the
 * existing outgoing edge, so Tab on a node in the middle of a path keeps the
 * path intact; with nothing downstream, the node is appended and connected.
 * On the error port it adds the node as the anchor's error handler.
 */
export function appendFlowDraftNode(
  snapshot: FlowDraftSnapshot,
  anchorId: string,
  type: FlowInsertableNodeType,
  options: FlowAppendOptions
): { snapshot: FlowDraftSnapshot; changed: boolean } {
  const anchor = snapshot.nodes.find((node) => node.id === anchorId);
  if (!anchor) return { snapshot, changed: false };

  const port =
    options.port === "error"
      ? nodeHasErrorPort(anchor)
        ? { handle: FAILURE_HANDLE_ID as string }
        : null
      : primarySourceHandle(anchor);
  if (!port) return { snapshot, changed: false };

  const insertOptions = {
    label: options.label,
    agentId: options.agentId,
    role: options.role,
    operation: options.operation,
    idFactory: options.idFactory,
  };
  const existing = outgoingFrom(snapshot.edges, anchorId, port.handle);
  if (existing && options.port === "primary") {
    return spliceFlowDraftNodeOnEdge(
      snapshot,
      existing.id,
      type,
      insertOptions
    );
  }
  if (existing) return { snapshot, changed: false };

  const vertical =
    detectFlowLayoutDirection(snapshot.nodes, snapshot.edges) === "vertical";
  const branch = options.port === "error" ? ERROR_BRANCH_OFFSET : 0;
  const position = vertical
    ? {
        x: anchor.position.x + branch,
        y: anchor.position.y + FLOW_LAYER_STEP.y,
      }
    : {
        x: anchor.position.x + FLOW_LAYER_STEP.x,
        y: anchor.position.y + branch,
      };
  const inserted = insertFlowDraftNode(snapshot, type, {
    ...insertOptions,
    position,
  });
  const insertedId = inserted.snapshot.selectedNodeId;
  if (!inserted.changed || !insertedId) return { snapshot, changed: false };

  const suffix = (
    options.idFactory ?? (() => crypto.randomUUID().slice(0, 8))
  )();
  return {
    changed: true,
    snapshot: {
      ...inserted.snapshot,
      edges: [
        ...inserted.snapshot.edges,
        {
          id: `${anchorId}-${insertedId}-${suffix}`,
          source: anchorId,
          sourceHandle: port.handle ?? undefined,
          target: insertedId,
          selected: false,
        },
      ],
    },
  };
}

type SpliceOptions = Omit<FlowAppendOptions, "port">;

/** Every node reachable from `fromId` along edges, never passing `stopId`. */
function downstreamOf(edges: FlowCanvasEdge[], fromId: string, stopId: string) {
  const reached = new Set<string>([fromId]);
  const queue = [fromId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const edge of edges) {
      if (edge.source !== id || edge.target === stopId) continue;
      if (reached.has(edge.target)) continue;
      reached.add(edge.target);
      queue.push(edge.target);
    }
  }
  return reached;
}

/**
 * Splice a node into an edge one step after its source, the way Tab and the
 * edge "+" insert, and push the rest of the path along when the new card
 * would otherwise land on top of the next one.
 */
export function spliceFlowDraftNodeOnEdge(
  snapshot: FlowDraftSnapshot,
  edgeId: string,
  type: FlowInsertableNodeType,
  options: SpliceOptions
): { snapshot: FlowDraftSnapshot; changed: boolean } {
  const edge = snapshot.edges.find((candidate) => candidate.id === edgeId);
  const source = snapshot.nodes.find((node) => node.id === edge?.source);
  const target = snapshot.nodes.find((node) => node.id === edge?.target);
  if (!edge || !source || !target) {
    return insertFlowDraftNodeOnEdge(snapshot, edgeId, type, options);
  }

  const axis =
    detectFlowLayoutDirection(snapshot.nodes, snapshot.edges) === "vertical"
      ? "y"
      : "x";
  const step = FLOW_LAYER_STEP[axis];
  const position = {
    ...source.position,
    [axis]: source.position[axis] + step,
  };
  const shift = source.position[axis] + 2 * step - target.position[axis];
  const moved =
    shift > 0 ? downstreamOf(snapshot.edges, target.id, source.id) : null;
  const roomy = moved
    ? {
        ...snapshot,
        nodes: snapshot.nodes.map((node) =>
          moved.has(node.id)
            ? {
                ...node,
                position: {
                  ...node.position,
                  [axis]: node.position[axis] + shift,
                },
              }
            : node
        ),
      }
    : snapshot;
  return insertFlowDraftNodeOnEdge(roomy, edgeId, type, {
    ...options,
    position,
  });
}

/** Move every selected node by the given delta. */
export function nudgeSelectedFlowDraftNodes(
  snapshot: FlowDraftSnapshot,
  delta: { x: number; y: number }
): { snapshot: FlowDraftSnapshot; changed: boolean } {
  if (!snapshot.nodes.some((node) => node.selected)) {
    return { snapshot, changed: false };
  }
  return {
    changed: true,
    snapshot: {
      ...snapshot,
      nodes: snapshot.nodes.map((node) =>
        node.selected
          ? {
              ...node,
              position: {
                x: node.position.x + delta.x,
                y: node.position.y + delta.y,
              },
            }
          : node
      ),
    },
  };
}
