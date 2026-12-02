import { useMemo, useState } from "react";
import {
  draftToGraph,
  type FlowCanvasNode,
  type FlowDraftSnapshot,
} from "@/lib/flows/editor";
import {
  describeFlowGraphPatch,
  diffFlowGraphs,
  type FlowPatchChange,
} from "@/lib/flows/graph-patch";
import {
  hasUsablePosition,
  layoutPatchedDraft,
  placeNodes,
} from "@/lib/flows/graph-patch-layout";
import {
  overlayFlowGraphPatch,
  type GhostNodeFlags,
} from "@/lib/flows/graph-patch-overlay";
import type { FlowVersionSummary } from "@/lib/flows/version-summary";
import type { FlowGraph } from "@/lib/types";

/** What the assistant handed back for one request or refinement. */
export type FlowPatchProposal = {
  request: string;
  summary: string | null;
  valid: boolean;
  errors: string[] | null;
  graph: FlowGraph;
};

/**
 * The one thing drawn over the draft at a time: an assistant proposal (the
 * draft it was made against, and what it would become) or a published
 * version being compared with the current draft.
 */
export type FlowGraphOverlay =
  | ({ kind: "patch"; base: FlowGraph; revision: number } & FlowPatchProposal)
  | { kind: "version"; version: FlowVersionSummary };

export type GhostSizes = Record<string, GhostNodeFlags["measured"]>;

/**
 * The overlay's state and everything the canvas and inspector read from it.
 * It never changes the draft: `viewDraft` is what the canvas draws and
 * `selectionDraft` what the inspector reads, with a selected proposal
 * standing in for its node. Actions live in `useFlowGraphOverlayActions`,
 * which needs the draft's updaters.
 */
export function useFlowGraphOverlayModel(draft: FlowDraftSnapshot | null) {
  const [overlay, setOverlay] = useState<FlowGraphOverlay | null>(null);
  const [ghostSizes, setGhostSizes] = useState<GhostSizes>({});

  const draftGraph = useMemo(
    () => (draft ? draftToGraph(draft) : null),
    [draft]
  );
  const comparison = useMemo(() => {
    if (!overlay || !draftGraph) return null;
    return overlay.kind === "patch"
      ? { base: overlay.base, next: overlay.graph }
      : { base: draftGraph, next: overlay.version.graph };
  }, [draftGraph, overlay]);
  const patch = useMemo(
    () =>
      comparison ? diffFlowGraphs(comparison.base, comparison.next) : null,
    [comparison]
  );
  const changes = useMemo<FlowPatchChange[]>(
    () =>
      patch && comparison ? describeFlowGraphPatch(patch, comparison) : [],
    [comparison, patch]
  );

  const ghostIds = useMemo(
    () => new Set(patch?.added.map((node) => node.id)),
    [patch]
  );
  // Nodes whose inspector edits the proposal rather than the draft.
  const proposedIds = useMemo(() => {
    if (overlay?.kind !== "patch" || !patch) return new Set<string>();
    return new Set([
      ...ghostIds,
      ...patch.changed.map(({ after }) => after.id),
    ]);
  }, [ghostIds, overlay?.kind, patch]);

  const ghostsMeasured = useMemo(
    () => [...ghostIds].every((id) => ghostSizes[id] !== undefined),
    [ghostIds, ghostSizes]
  );

  // Ghosts go where Tidy would put them, so a patch never flows backwards.
  // A version keeps its own positions unless an added node has none usable.
  const layout = useMemo(() => {
    if (!draft || !patch || !overlay || patch.added.length === 0) return null;
    if (overlay.kind === "version" && patch.added.every(hasUsablePosition)) {
      return null;
    }
    return layoutPatchedDraft(draft, patch, ghostSizes);
  }, [draft, ghostSizes, overlay, patch]);

  const viewDraft = useMemo<FlowDraftSnapshot | null>(() => {
    if (!draft || !patch || !overlay) return draft;
    const flags: Record<string, GhostNodeFlags> = {};
    for (const id of ghostIds) {
      flags[id] = {
        selected: draft.selectedNodeId === id,
        measured: ghostSizes[id],
      };
    }
    const drawn = overlayFlowGraphPatch({
      nodes: placeNodes(draft.nodes, layout),
      edges: draft.edges,
      patch: { ...patch, added: placeNodes(patch.added, layout) },
      ghostFlags: flags,
      selectable: overlay.kind === "patch",
    });
    return { ...draft, nodes: drawn.nodes, edges: drawn.edges };
  }, [draft, ghostIds, ghostSizes, layout, overlay, patch]);

  const selectedProposedNode = useMemo(() => {
    const id = draft?.selectedNodeId;
    if (!id || overlay?.kind !== "patch" || !proposedIds.has(id)) return null;
    return overlay.graph.nodes.find((node) => node.id === id) ?? null;
  }, [draft?.selectedNodeId, overlay, proposedIds]);

  const selectionDraft = useMemo<FlowDraftSnapshot | null>(() => {
    if (!draft || !selectedProposedNode) return draft;
    const stand: FlowCanvasNode = {
      ...selectedProposedNode,
      data: { ...selectedProposedNode.data },
      selected: true,
    };
    return {
      ...draft,
      nodes: [...draft.nodes.filter((node) => node.id !== stand.id), stand],
    };
  }, [draft, selectedProposedNode]);

  return {
    overlay,
    setOverlay,
    setGhostSizes,
    draftGraph,
    patch,
    layout,
    changes,
    ghostIds,
    proposedIds,
    viewDraft,
    selectionDraft,
    selectedNodeProposed: selectedProposedNode !== null,
    ghostsMeasured,
  };
}

export type FlowGraphOverlayModel = ReturnType<typeof useFlowGraphOverlayModel>;
