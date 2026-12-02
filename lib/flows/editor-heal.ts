import type { Edge } from "@xyflow/react";

type HealTarget = { target: string; targetHandle: string | null | undefined };

/**
 * Where a deleted node's main path ended up: the surviving nodes reached by
 * following default-handle edges through the deleted set. Branch, error and
 * classify handles are not followed, because reconnecting across them would
 * change what the graph means.
 */
function resolveSurvivingTargets(
  nodeId: string,
  edges: Edge[],
  deletedIds: Set<string>,
  visited: Set<string>
): HealTarget[] {
  if (visited.has(nodeId)) return [];
  visited.add(nodeId);
  const targets: HealTarget[] = [];
  for (const edge of edges) {
    if (edge.source !== nodeId || edge.sourceHandle) continue;
    if (deletedIds.has(edge.target)) {
      targets.push(
        ...resolveSurvivingTargets(edge.target, edges, deletedIds, visited)
      );
    } else {
      targets.push({ target: edge.target, targetHandle: edge.targetHandle });
    }
  }
  return targets;
}

/**
 * Edges that keep the path connected after `deletedIds` are removed. Each
 * edge entering the deleted set is extended to the single node the deleted
 * chain led to. A chain that fans out, branches or dead-ends is left open
 * rather than guessed at.
 */
export function healEdgesAcrossDeletedNodes(
  edges: Edge[],
  deletedIds: Set<string>
): Edge[] {
  if (deletedIds.size === 0) return [];
  const healed: Edge[] = [];
  const exists = (
    source: string,
    sourceHandle: string | null | undefined,
    target: string
  ) =>
    [...edges, ...healed].some(
      (edge) =>
        edge.source === source &&
        (edge.sourceHandle ?? null) === (sourceHandle ?? null) &&
        edge.target === target &&
        !deletedIds.has(edge.target)
    );

  for (const incoming of edges) {
    if (deletedIds.has(incoming.source) || !deletedIds.has(incoming.target))
      continue;
    const targets = resolveSurvivingTargets(
      incoming.target,
      edges,
      deletedIds,
      new Set()
    );
    const unique = new Map(targets.map((entry) => [entry.target, entry]));
    if (unique.size !== 1) continue;
    const [only] = unique.values();
    if (only.target === incoming.source) continue;
    if (exists(incoming.source, incoming.sourceHandle, only.target)) continue;
    healed.push({
      id: `${incoming.id}-heal-${only.target}`,
      source: incoming.source,
      sourceHandle: incoming.sourceHandle ?? undefined,
      target: only.target,
      targetHandle: only.targetHandle ?? undefined,
      selected: false,
    });
  }
  return healed;
}
