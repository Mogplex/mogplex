import type { FlowEdge, FlowGraph, FlowNode } from "@/lib/types";
import { FAILURE_HANDLE_ID } from "./graph-helpers";

/**
 * The difference between two flow graphs, node by node and edge by edge. The
 * assistant's proposals and the version diff are both drawn from one of
 * these: `added` nodes are ghosts, `removed` and `changed` mark nodes that
 * already sit on the canvas.
 */
export type FlowGraphPatch = {
  added: FlowNode[];
  removed: FlowNode[];
  changed: Array<{ before: FlowNode; after: FlowNode }>;
  addedEdges: FlowEdge[];
  removedEdges: FlowEdge[];
};

/** The node shape a patch can be applied to: graph nodes and canvas nodes. */
export type PatchableNode = {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
};

export type PatchableEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

export const EMPTY_FLOW_GRAPH_PATCH: FlowGraphPatch = {
  added: [],
  removed: [],
  changed: [],
  addedEdges: [],
  removedEdges: [],
};

/** Edges are matched by their endpoints, not their ids, which tools rename. */
export function flowEdgeKey(edge: PatchableEdge) {
  return [
    edge.source,
    edge.sourceHandle ?? "",
    edge.target,
    edge.targetHandle ?? "",
  ].join("\u0000");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * Whether two versions of a node differ in what they do. Position is layout,
 * not behaviour, and `display` is render-only, so neither counts.
 */
function nodeBehaviourChanged(before: PatchableNode, after: PatchableNode) {
  if (before.type !== after.type) return true;
  const { display: _beforeDisplay, ...beforeData } = before.data;
  const { display: _afterDisplay, ...afterData } = after.data;
  return stableStringify(beforeData) !== stableStringify(afterData);
}

/** What changes when `base` becomes `next`. */
export function diffFlowGraphs(
  base: FlowGraph,
  next: FlowGraph
): FlowGraphPatch {
  const baseNodes = new Map(base.nodes.map((node) => [node.id, node]));
  const nextNodes = new Map(next.nodes.map((node) => [node.id, node]));
  const baseEdges = new Map(
    base.edges.map((edge) => [flowEdgeKey(edge), edge])
  );
  const nextEdges = new Map(
    next.edges.map((edge) => [flowEdgeKey(edge), edge])
  );

  const patch: FlowGraphPatch = {
    added: [],
    removed: [],
    changed: [],
    addedEdges: [],
    removedEdges: [],
  };
  for (const node of next.nodes) {
    const before = baseNodes.get(node.id);
    if (!before) patch.added.push(node);
    else if (nodeBehaviourChanged(before, node)) {
      patch.changed.push({ before, after: node });
    }
  }
  for (const node of base.nodes) {
    if (!nextNodes.has(node.id)) patch.removed.push(node);
  }
  for (const [key, edge] of nextEdges) {
    if (!baseEdges.has(key)) patch.addedEdges.push(edge);
  }
  for (const [key, edge] of baseEdges) {
    if (!nextEdges.has(key)) patch.removedEdges.push(edge);
  }
  return patch;
}

/**
 * Whether a node both graphs share sits somewhere else in `next`. The diff
 * ignores layout, so this is what tells a version that only rearranges the
 * draft apart from one that matches it.
 */
export function flowGraphLayoutDiffers(base: FlowGraph, next: FlowGraph) {
  const baseById = new Map(base.nodes.map((node) => [node.id, node.position]));
  return next.nodes.some((node) => {
    const before = baseById.get(node.id);
    return (
      before !== undefined &&
      (before.x !== node.position.x || before.y !== node.position.y)
    );
  });
}

export function isEmptyFlowGraphPatch(patch: FlowGraphPatch) {
  return (
    patch.added.length === 0 &&
    patch.removed.length === 0 &&
    patch.changed.length === 0 &&
    patch.addedEdges.length === 0 &&
    patch.removedEdges.length === 0
  );
}

function uniqueEdgeId(id: string, taken: Set<string>) {
  if (!taken.has(id)) return id;
  let suffix = 2;
  while (taken.has(`${id}-${suffix}`)) suffix += 1;
  return `${id}-${suffix}`;
}

/**
 * Apply a patch to the graph as it is now, which may have moved on since the
 * patch was drawn. Removed nodes take their edges with them, changed nodes
 * keep their current position, and an edge is only added when both of its
 * ends exist and the same connection is not already there.
 */
export function applyFlowGraphPatch<
  N extends PatchableNode,
  E extends PatchableEdge,
>(
  graph: { nodes: N[]; edges: E[] },
  patch: FlowGraphPatch
): { nodes: Array<N | PatchableNode>; edges: Array<E | PatchableEdge> } {
  const removedIds = new Set(patch.removed.map((node) => node.id));
  const changedById = new Map(
    patch.changed.map(({ after }) => [after.id, after])
  );
  const nodes: Array<N | PatchableNode> = graph.nodes
    .filter((node) => !removedIds.has(node.id))
    .map((node) => {
      const after = changedById.get(node.id);
      return after
        ? { ...node, type: after.type, data: { ...after.data } }
        : node;
    });
  const presentIds = new Set(nodes.map((node) => node.id));
  for (const node of patch.added) {
    if (presentIds.has(node.id)) continue;
    nodes.push({
      id: node.id,
      type: node.type,
      position: { ...node.position },
      data: { ...node.data },
    });
    presentIds.add(node.id);
  }

  const removedKeys = new Set(patch.removedEdges.map(flowEdgeKey));
  const edges: Array<E | PatchableEdge> = graph.edges.filter(
    (edge) =>
      presentIds.has(edge.source) &&
      presentIds.has(edge.target) &&
      !removedKeys.has(flowEdgeKey(edge))
  );
  const keys = new Set(edges.map(flowEdgeKey));
  const ids = new Set(edges.map((edge) => edge.id));
  for (const edge of patch.addedEdges) {
    const key = flowEdgeKey(edge);
    if (keys.has(key)) continue;
    if (!presentIds.has(edge.source) || !presentIds.has(edge.target)) continue;
    const id = uniqueEdgeId(edge.id, ids);
    edges.push({
      id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
    });
    keys.add(key);
    ids.add(id);
  }
  return { nodes, edges };
}

export type FlowPatchChangeKind = "added" | "removed" | "changed";

/** One line of the inspector's change list. */
export type FlowPatchChange = {
  nodeId: string;
  kind: FlowPatchChangeKind;
  label: string;
  /** Where an added node attaches: "after Build preview" or "on error of …". */
  context: string | null;
};

const NODE_TYPE_LABELS: Record<string, string> = {
  start: "Trigger",
  agent: "Agent",
  action: "Action",
  condition: "If",
  classify: "Classify",
  parallel: "Parallel",
  join: "Join",
  delay: "Wait",
  await_event: "Await event",
  set_variable: "Set variable",
  transform: "Transform",
  end: "End",
};

export function flowNodeDisplayLabel(
  node: Pick<PatchableNode, "type" | "data">
) {
  const label =
    typeof node.data.label === "string" ? node.data.label.trim() : "";
  if (label) return label;
  return NODE_TYPE_LABELS[node.type ?? ""] ?? "Node";
}

function attachmentContext(
  node: FlowNode,
  patch: FlowGraphPatch,
  labelsById: Map<string, string>
) {
  const incoming = patch.addedEdges.find((edge) => edge.target === node.id);
  if (!incoming) return null;
  const source = labelsById.get(incoming.source);
  if (!source) return null;
  if (incoming.sourceHandle === FAILURE_HANDLE_ID)
    return `on error of ${source}`;
  return `after ${source}`;
}

/**
 * The patch as a list a person can read, one line per node, in graph order:
 * additions, then changes, then removals. Nodes that exist already go by the
 * name they have now, even when the patch renames them.
 */
export function describeFlowGraphPatch(
  patch: FlowGraphPatch,
  graphs: { base: FlowGraph; next: FlowGraph }
): FlowPatchChange[] {
  const labelsById = new Map<string, string>();
  for (const node of [...graphs.next.nodes, ...graphs.base.nodes]) {
    labelsById.set(node.id, flowNodeDisplayLabel(node));
  }
  return [
    ...patch.added.map((node) => ({
      nodeId: node.id,
      kind: "added" as const,
      label: flowNodeDisplayLabel(node),
      context: attachmentContext(node, patch, labelsById),
    })),
    ...patch.changed.map(({ before }) => ({
      nodeId: before.id,
      kind: "changed" as const,
      label: flowNodeDisplayLabel(before),
      context: null,
    })),
    ...patch.removed.map((node) => ({
      nodeId: node.id,
      kind: "removed" as const,
      label: flowNodeDisplayLabel(node),
      context: null,
    })),
  ];
}

/** "+3 nodes", "−1 node", "+5 edges": the composer's chips, zero counts left out. */
export function summarizeFlowGraphPatch(patch: FlowGraphPatch): string[] {
  const plural = (count: number, word: string) =>
    `${count} ${word}${count === 1 ? "" : "s"}`;
  return [
    patch.added.length > 0 ? `+${plural(patch.added.length, "node")}` : null,
    patch.changed.length > 0
      ? `~${plural(patch.changed.length, "node")}`
      : null,
    patch.removed.length > 0
      ? `−${plural(patch.removed.length, "node")}`
      : null,
    patch.addedEdges.length > 0
      ? `+${plural(patch.addedEdges.length, "edge")}`
      : null,
    patch.removedEdges.length > 0
      ? `−${plural(patch.removedEdges.length, "edge")}`
      : null,
  ].filter((chip): chip is string => chip !== null);
}
