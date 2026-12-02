import type {
  FlowCanvasEdge,
  FlowCanvasNode,
  FlowDraftSnapshot,
} from "./editor";
import { FAILURE_HANDLE_ID } from "./graph-helpers";

/**
 * horizontal and vertical lay the graph out left-to-right or top-to-bottom and
 * reorder siblings to reduce crossings. tidy keeps the graph's current direction
 * and the user's sibling order, and only snaps nodes onto clean layers.
 */
export type FlowLayoutMode = "horizontal" | "vertical" | "tidy";
export type FlowLayoutDirection = "horizontal" | "vertical";

type Size = { width: number; height: number };

const DEFAULT_NODE_SIZE: Size = { width: 232, height: 120 };
/** Gap between consecutive layers, along the flow direction. */
const LAYER_GAP = 96;

/**
 * How far one layer sits from the next with default-sized cards, so nodes
 * placed by hand (Tab, the edge "+") land where Layout would put them.
 */
export const FLOW_LAYER_STEP = {
  x: DEFAULT_NODE_SIZE.width + LAYER_GAP,
  y: DEFAULT_NODE_SIZE.height + LAYER_GAP,
} as const;
/** Gap between siblings inside one layer, across the flow direction. */
const SIBLING_GAP = 48;
const ORDERING_SWEEPS = 4;

function nodeSize(node: FlowCanvasNode): Size {
  return {
    width: node.measured?.width ?? node.width ?? DEFAULT_NODE_SIZE.width,
    height: node.measured?.height ?? node.height ?? DEFAULT_NODE_SIZE.height,
  };
}

/**
 * The direction edges mostly travel in, judged from node positions. A graph
 * with no edges reads as horizontal, the editor's default.
 */
export function detectFlowLayoutDirection(
  nodes: FlowCanvasNode[],
  edges: FlowCanvasEdge[]
): FlowLayoutDirection {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let horizontal = 0;
  let vertical = 0;
  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    horizontal += Math.abs(target.position.x - source.position.x);
    vertical += Math.abs(target.position.y - source.position.y);
  }
  return vertical > horizontal ? "vertical" : "horizontal";
}

function sortedRoots(nodes: FlowCanvasNode[], indegree: Map<string, number>) {
  return nodes
    .filter((node) => (indegree.get(node.id) ?? 0) === 0)
    .sort((left, right) => {
      if (left.type === "start" && right.type !== "start") return -1;
      if (right.type === "start" && left.type !== "start") return 1;
      return 0;
    });
}

/**
 * Depth-first walk from the roots. Edges that point back at a node still on
 * the stack close a cycle and are left out of layering; the discovery order
 * seeds sibling order, with error routes visited after the main path.
 */
function walkGraph(nodes: FlowCanvasNode[], edges: FlowCanvasEdge[]) {
  const outgoing = new Map<string, FlowCanvasEdge[]>();
  const indegree = new Map<string, number>();
  for (const node of nodes) {
    outgoing.set(node.id, []);
    indegree.set(node.id, 0);
  }
  for (const edge of edges) {
    outgoing.get(edge.source)?.push(edge);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }
  for (const list of outgoing.values()) {
    list.sort(
      (left, right) =>
        Number(left.sourceHandle === FAILURE_HANDLE_ID) -
        Number(right.sourceHandle === FAILURE_HANDLE_ID)
    );
  }

  const discovery = new Map<string, number>();
  const onStack = new Set<string>();
  const forwardEdges: FlowCanvasEdge[] = [];
  const visit = (nodeId: string) => {
    discovery.set(nodeId, discovery.size);
    onStack.add(nodeId);
    for (const edge of outgoing.get(nodeId) ?? []) {
      if (onStack.has(edge.target)) continue;
      forwardEdges.push(edge);
      if (!discovery.has(edge.target)) visit(edge.target);
    }
    onStack.delete(nodeId);
  };
  for (const root of sortedRoots(nodes, indegree)) {
    if (!discovery.has(root.id)) visit(root.id);
  }
  // Nodes only reachable through a cycle have no root of their own.
  for (const node of nodes) {
    if (!discovery.has(node.id)) visit(node.id);
  }
  return { discovery, forwardEdges };
}

/** Longest-path layering over the acyclic edges. */
function assignLayers(nodes: FlowCanvasNode[], forwardEdges: FlowCanvasEdge[]) {
  const layer = new Map(nodes.map((node) => [node.id, 0]));
  const indegree = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>(
    nodes.map((node) => [node.id, []])
  );
  for (const edge of forwardEdges) {
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }
  const queue = nodes
    .filter((node) => indegree.get(node.id) === 0)
    .map((node) => node.id);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    const nextLayer = (layer.get(current) ?? 0) + 1;
    for (const target of outgoing.get(current) ?? []) {
      if (nextLayer > (layer.get(target) ?? 0)) layer.set(target, nextLayer);
      const remaining = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, remaining);
      if (remaining === 0) queue.push(target);
    }
  }
  return layer;
}

function groupLayers(nodes: FlowCanvasNode[], layer: Map<string, number>) {
  const layers: string[][] = [];
  for (const node of nodes) {
    const index = layer.get(node.id) ?? 0;
    (layers[index] ??= []).push(node.id);
  }
  return layers.filter((ids) => ids.length > 0);
}

/** Barycenter sweeps: each node moves toward the mean index of its neighbors. */
function reduceCrossings(layers: string[][], forwardEdges: FlowCanvasEdge[]) {
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  const link = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const edge of forwardEdges) {
    link(parents, edge.target, edge.source);
    link(children, edge.source, edge.target);
  }
  const reorder = (
    ids: string[],
    reference: string[],
    links: Map<string, string[]>
  ) => {
    const position = new Map(reference.map((id, index) => [id, index]));
    const weight = (id: string, fallback: number) => {
      const indexes = (links.get(id) ?? [])
        .map((neighbor) => position.get(neighbor))
        .filter((index): index is number => index !== undefined);
      if (indexes.length === 0) return fallback;
      return indexes.reduce((sum, index) => sum + index, 0) / indexes.length;
    };
    return ids
      .map((id, index) => ({ id, index, weight: weight(id, index) }))
      .sort(
        (left, right) => left.weight - right.weight || left.index - right.index
      )
      .map((entry) => entry.id);
  };

  for (let sweep = 0; sweep < ORDERING_SWEEPS; sweep += 1) {
    for (let index = 1; index < layers.length; index += 1) {
      layers[index] = reorder(layers[index], layers[index - 1], parents);
    }
    for (let index = layers.length - 2; index >= 0; index -= 1) {
      layers[index] = reorder(layers[index], layers[index + 1], children);
    }
  }
}

function crossAxisValue(node: FlowCanvasNode, direction: FlowLayoutDirection) {
  return direction === "horizontal" ? node.position.y : node.position.x;
}

function boundingBox(
  nodes: FlowCanvasNode[],
  position: (node: FlowCanvasNode) => { x: number; y: number }
) {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  for (const node of nodes) {
    const point = position(node);
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
  }
  return { minX, minY };
}

/**
 * Lay the graph out in layers from its edge structure. The graph keeps its
 * top-left corner, so the canvas does not jump away from what was on screen.
 */
export function layoutFlowDraft(
  snapshot: FlowDraftSnapshot,
  mode: FlowLayoutMode,
  /** For tidy: the direction to keep, when the caller knows it better. */
  options?: { direction?: FlowLayoutDirection }
): { snapshot: FlowDraftSnapshot; changed: boolean } {
  const { nodes } = snapshot;
  if (nodes.length === 0) return { snapshot, changed: false };

  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = snapshot.edges.filter(
    (edge) =>
      edge.source !== edge.target &&
      nodeIds.has(edge.source) &&
      nodeIds.has(edge.target)
  );
  const direction: FlowLayoutDirection =
    mode === "tidy"
      ? (options?.direction ?? detectFlowLayoutDirection(nodes, edges))
      : mode;
  const byId = new Map(nodes.map((node) => [node.id, node]));

  const { discovery, forwardEdges } = walkGraph(nodes, edges);
  const layers = groupLayers(nodes, assignLayers(nodes, forwardEdges));
  for (const ids of layers) {
    ids.sort((left, right) => {
      if (mode !== "tidy")
        return (discovery.get(left) ?? 0) - (discovery.get(right) ?? 0);
      const leftNode = byId.get(left);
      const rightNode = byId.get(right);
      if (!leftNode || !rightNode) return 0;
      return (
        crossAxisValue(leftNode, direction) -
        crossAxisValue(rightNode, direction)
      );
    });
  }
  if (mode !== "tidy") reduceCrossings(layers, forwardEdges);

  const along = (size: Size) =>
    direction === "horizontal" ? size.width : size.height;
  const across = (size: Size) =>
    direction === "horizontal" ? size.height : size.width;
  const placed = new Map<string, { x: number; y: number }>();
  let mainOffset = 0;
  for (const ids of layers) {
    const sizes = ids.map((id) => {
      const node = byId.get(id);
      return node ? nodeSize(node) : DEFAULT_NODE_SIZE;
    });
    const layerDepth = Math.max(...sizes.map(along));
    const layerSpan =
      sizes.reduce((sum, size) => sum + across(size), 0) +
      SIBLING_GAP * (ids.length - 1);
    let crossOffset = -layerSpan / 2;
    for (const [index, id] of ids.entries()) {
      const size = sizes[index];
      const main = mainOffset + (layerDepth - along(size)) / 2;
      placed.set(
        id,
        direction === "horizontal"
          ? { x: main, y: crossOffset }
          : { x: crossOffset, y: main }
      );
      crossOffset += across(size) + SIBLING_GAP;
    }
    mainOffset += layerDepth + LAYER_GAP;
  }

  const before = boundingBox(nodes, (node) => node.position);
  const after = boundingBox(
    nodes,
    (node) => placed.get(node.id) ?? node.position
  );
  let changed = false;
  const nextNodes = nodes.map((node) => {
    const point = placed.get(node.id);
    if (!point) return node;
    const position = {
      x: Math.round(point.x - after.minX + before.minX),
      y: Math.round(point.y - after.minY + before.minY),
    };
    if (position.x === node.position.x && position.y === node.position.y)
      return node;
    changed = true;
    return { ...node, position };
  });

  return changed
    ? { changed, snapshot: { ...snapshot, nodes: nextNodes } }
    : { changed, snapshot };
}
