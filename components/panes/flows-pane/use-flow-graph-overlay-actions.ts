import type {
  CanvasSnapshot,
  DraftOutcome,
} from "@/components/flows/use-flow-assistant-chat";
import type { FlowAssistantResultData } from "@/lib/flows/assistant-chat-payload";
import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import type { NodeChange, ReactFlowInstance } from "@xyflow/react";
import type {
  FlowCanvasEdge,
  FlowCanvasNode,
  FlowDraftSnapshot,
} from "@/lib/flows/editor";
import {
  diffFlowGraphs,
  isEmptyFlowGraphPatch,
  type FlowGraphPatch,
} from "@/lib/flows/graph-patch";
import {
  hasUsablePosition,
  type NodePositions,
} from "@/lib/flows/graph-patch-layout";
import {
  isPatchEdgeId,
  PATCH_EDGE_REMOVED_CLASS,
} from "@/lib/flows/graph-patch-overlay";
import type { FlowVersionDetail } from "@/lib/flows/version-summary";
import { flowEscapeOwner } from "@/lib/flows/canvas-shortcuts";
import { flowFitViewOptions } from "@/lib/flows/fit-view";
import type { FlowGraph, FlowNode } from "@/lib/types";
import type {
  FlowGraphOverlay,
  FlowGraphOverlayModel,
  FlowPatchProposal,
  GhostSizes,
} from "./use-flow-graph-overlay";

/** The composer's root class, so a fit can keep the patch above it. */
export const ASSISTANT_COMPOSER_CLASS = "flows-assistant-composer";

type UpdateDraft = (
  updater: (current: FlowDraftSnapshot) => FlowDraftSnapshot,
  options?: { recordHistory?: boolean; mergeKey?: string | null }
) => void;

export type UpdateNodeData = (
  nodeId: string,
  updater: (data: Record<string, unknown>) => Record<string, unknown>,
  options?: { mergeKey?: string | null }
) => void;

export interface FlowGraphOverlayActionsDeps {
  model: FlowGraphOverlayModel;
  /** The canvas's edges, overlay included, as the derived canvas drew them. */
  renderedEdges: FlowCanvasEdge[];
  updateDraft: UpdateDraft;
  onNodesChange: (changes: NodeChange<FlowCanvasNode>[]) => void;
  applyGraphPatch: (
    patch: FlowGraphPatch,
    positions?: NodePositions | null
  ) => void;
  restoreGraph: (graph: FlowGraph) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  reactFlowRef: RefObject<ReactFlowInstance<FlowCanvasNode> | null>;
  /** A run is replayed: the draft is read-only, so no patch or diff stays open. */
  suspended?: boolean;
  /** Replaces the fit above the composer (the phone keeps its 60% placement). */
  fitGraph?: (instance: ReactFlowInstance<FlowCanvasNode>) => void;
}

function selectOnly(
  current: FlowDraftSnapshot,
  nodeId: string
): FlowDraftSnapshot {
  return {
    ...current,
    nodes: current.nodes.map((node) =>
      Boolean(node.selected) === (node.id === nodeId)
        ? node
        : { ...node, selected: node.id === nodeId }
    ),
    edges: current.edges.map((edge) =>
      edge.selected ? { ...edge, selected: false } : edge
    ),
    selectedNodeId: nodeId,
  };
}

function selectNone(current: FlowDraftSnapshot): FlowDraftSnapshot {
  const anySelected =
    current.selectedNodeId !== null ||
    current.nodes.some((node) => node.selected) ||
    current.edges.some((edge) => edge.selected);
  if (!anySelected) return current;
  return {
    ...current,
    nodes: current.nodes.map((node) =>
      node.selected ? { ...node, selected: false } : node
    ),
    edges: current.edges.map((edge) =>
      edge.selected ? { ...edge, selected: false } : edge
    ),
    selectedNodeId: null,
  };
}

function clearSelectedNodeId(current: FlowDraftSnapshot) {
  return current.selectedNodeId === null
    ? current
    : { ...current, selectedNodeId: null };
}

/** Run `task` once layout settles (two frames); returns a cancel. */
function afterLayout(task: () => void) {
  let second: number | null = null;
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(task);
  });
  return () => {
    cancelAnimationFrame(first);
    if (second !== null) cancelAnimationFrame(second);
  };
}

/** Fit the whole graph above the composer at the foot of the canvas. */
function fitClearOfComposer(
  instance: ReactFlowInstance<FlowCanvasNode> | null
) {
  const composer = document.querySelector<HTMLElement>(
    `.${ASSISTANT_COMPOSER_CLASS}`
  );
  const bottom = (composer?.offsetHeight ?? 0) + 40;
  void instance?.fitView(
    flowFitViewOptions({
      top: "40px",
      left: "40px",
      right: "40px",
      bottom: `${bottom}px`,
    })
  );
}

function fitOverlay(
  instance: ReactFlowInstance<FlowCanvasNode> | null,
  fitGraph: ((instance: ReactFlowInstance<FlowCanvasNode>) => void) | undefined
) {
  if (instance && fitGraph) fitGraph(instance);
  else fitClearOfComposer(instance);
}

/**
 * What you can do with the overlay: tune proposed nodes, accept, discard,
 * compare a version, restore it. The draft changes only on Accept or
 * Restore, each one undoable step; the palette folds to its strip while an
 * overlay is open and comes back as it was.
 */
export function useFlowGraphOverlayActions(deps: FlowGraphOverlayActionsDeps) {
  const {
    model,
    renderedEdges,
    updateDraft,
    onNodesChange,
    applyGraphPatch,
    restoreGraph,
    sidebarCollapsed,
    setSidebarCollapsed,
    reactFlowRef,
    suspended = false,
    fitGraph,
  } = deps;
  const { overlay, setOverlay, setGhostSizes, patch, ghostIds, proposedIds } =
    model;
  const paletteBeforeRef = useRef<boolean | null>(null);

  /** Ghost nodes are not in the draft: keep their size and selection here. */
  const handleNodesChange = useCallback(
    (changes: NodeChange<FlowCanvasNode>[]) => {
      const rest: NodeChange<FlowCanvasNode>[] = [];
      const sizes: GhostSizes = {};
      let selection: { id: string; selected: boolean } | null = null;
      for (const change of changes) {
        if (!("id" in change) || !ghostIds.has(change.id)) {
          rest.push(change);
          continue;
        }
        if (change.type === "dimensions" && change.dimensions) {
          sizes[change.id] = change.dimensions;
        }
        if (change.type === "select" && (change.selected || !selection)) {
          selection = { id: change.id, selected: change.selected };
        }
      }
      if (rest.length > 0) onNodesChange(rest);
      if (Object.keys(sizes).length > 0) {
        setGhostSizes((current) => ({ ...current, ...sizes }));
      }
      if (!selection) return;
      const { id, selected } = selection;
      updateDraft(
        (current) =>
          selected
            ? { ...current, selectedNodeId: id }
            : current.selectedNodeId === id
              ? clearSelectedNodeId(current)
              : current,
        { recordHistory: false }
      );
    },
    [ghostIds, onNodesChange, setGhostSizes, updateDraft]
  );

  /**
   * Proposed edges draw dashed and dropped ones dotted; neither takes an
   * inserted node, which is for real edges.
   */
  const readOnly = overlay?.kind === "version";
  const canvasEdges = useMemo(
    () =>
      renderedEdges.map((edge) => {
        const patchKind = isPatchEdgeId(edge.id)
          ? "added"
          : edge.className === PATCH_EDGE_REMOVED_CLASS
            ? "removed"
            : null;
        if (patchKind) {
          return {
            ...edge,
            data: { ...edge.data, onInsertMenu: undefined, patch: patchKind },
          };
        }
        // A version diff is read-only: no inserting nodes into its edges.
        return readOnly
          ? {
              ...edge,
              selectable: false,
              data: { ...edge.data, onInsertMenu: undefined },
            }
          : edge;
      }),
    [readOnly, renderedEdges]
  );

  const selectChange = useCallback(
    (nodeId: string) => {
      updateDraft((current) => selectOnly(current, nodeId), {
        recordHistory: false,
      });
    },
    [updateDraft]
  );

  const updateProposal = useCallback(
    (update: (graph: FlowGraph) => FlowGraph) => {
      setOverlay((current) =>
        current?.kind === "patch"
          ? { ...current, graph: update(current.graph) }
          : current
      );
    },
    [setOverlay]
  );

  /** Inspector edits go to the proposal for proposed nodes, else the draft. */
  const routeUpdateNodeData = useCallback(
    (updateNodeData: UpdateNodeData): UpdateNodeData =>
      (nodeId, updater, options) => {
        if (!proposedIds.has(nodeId)) {
          updateNodeData(nodeId, updater, options);
          return;
        }
        updateProposal((graph) => ({
          ...graph,
          nodes: graph.nodes.map((node) =>
            node.id === nodeId
              ? // Inspectors edit data as a record; the node keeps its type.
                ({ ...node, data: updater(node.data) } as FlowNode)
              : node
          ),
        }));
      },
    [proposedIds, updateProposal]
  );

  /** Removing a proposed node takes it, and its edges, out of the proposal. */
  const removeProposedNode = useCallback(
    (nodeId: string) => {
      updateProposal((graph) => ({
        ...graph,
        nodes: graph.nodes.filter((node) => node.id !== nodeId),
        edges: graph.edges.filter(
          (edge) => edge.source !== nodeId && edge.target !== nodeId
        ),
      }));
      updateDraft(clearSelectedNodeId, { recordHistory: false });
    },
    [updateDraft, updateProposal]
  );

  const open = useCallback(
    (next: FlowGraphOverlay) => {
      if (paletteBeforeRef.current === null) {
        paletteBeforeRef.current = sidebarCollapsed;
        setSidebarCollapsed(true);
      }
      setOverlay(next);
    },
    [setOverlay, setSidebarCollapsed, sidebarCollapsed]
  );

  const close = useCallback(() => {
    setOverlay(null);
    setGhostSizes({});
    if (paletteBeforeRef.current !== null) {
      setSidebarCollapsed(paletteBeforeRef.current);
      paletteBeforeRef.current = null;
    }
    updateDraft(clearSelectedNodeId, { recordHistory: false });
    // The palette is back and the graph may have grown: show all of it.
    afterLayout(() => fitOverlay(reactFlowRef.current, fitGraph));
  }, [
    fitGraph,
    reactFlowRef,
    setGhostSizes,
    setOverlay,
    setSidebarCollapsed,
    updateDraft,
  ]);

  const propose = useCallback(
    (proposal: FlowPatchProposal) => {
      if (!model.draftGraph) return;
      // A refinement keeps the draft the first proposal was made against.
      const refining = overlay?.kind === "patch";
      const base = refining ? overlay.base : model.draftGraph;
      if (isEmptyFlowGraphPatch(diffFlowGraphs(base, proposal.graph))) {
        if (refining) close();
        return;
      }
      open({
        kind: "patch",
        base,
        revision: refining ? overlay.revision + 1 : 1,
        ...proposal,
      });
    },
    [close, model.draftGraph, open, overlay]
  );

  const accept = useCallback(() => {
    if (overlay?.kind !== "patch" || !patch || !overlay.valid) return;
    applyGraphPatch(patch, model.layout);
    close();
  }, [applyGraphPatch, close, model.layout, overlay, patch]);

  const applyDirected = (
    result: FlowAssistantResultData,
    snapshot: CanvasSnapshot
  ): DraftOutcome => {
    const draft = model.draftGraph;
    const pending = overlay?.kind === "patch" ? overlay : null;
    if (
      !draft ||
      suspended ||
      overlay?.kind === "version" ||
      snapshot.source !== (pending ? "proposal" : "draft") ||
      !isEmptyFlowGraphPatch(
        diffFlowGraphs(snapshot.graph, pending?.graph ?? draft)
      ) ||
      (pending && !isEmptyFlowGraphPatch(diffFlowGraphs(pending.base, draft)))
    ) {
      return {
        text: "The canvas changed during this turn. Please ask me to check the current draft before applying the edit.",
      };
    }
    const next = result.graph ?? pending?.graph ?? draft;
    const changes = diffFlowGraphs(draft, next);
    if (isEmptyFlowGraphPatch(changes)) {
      if (pending) close();
      return { text: "The draft already matches the requested change." };
    }
    applyGraphPatch(
      changes,
      pending && !result.graph ? model.layout : undefined
    );
    close();
    return {
      text: result.summary
        ? `Applied to draft. ${result.summary}`
        : "Applied to draft.",
      diff: { base: draft, next, patch: changes },
    };
  };

  const showVersion = useCallback(
    (version: FlowVersionDetail) => {
      // Nothing stays selected (and editable) under a read-only diff.
      updateDraft(selectNone, { recordHistory: false });
      open({ kind: "version", version });
    },
    [open, updateDraft]
  );

  const restoreVersion = useCallback(() => {
    if (overlay?.kind !== "version") return;
    // A version's own positions win; only nodes without one take the layout's.
    const { graph } = overlay.version;
    const layout = model.layout;
    restoreGraph({
      ...graph,
      nodes: graph.nodes.map((node) => {
        const placed = layout?.get(node.id);
        return hasUsablePosition(node) || !placed
          ? node
          : { ...node, position: placed };
      }),
    });
    close();
  }, [close, model.layout, overlay, restoreGraph]);

  // Replaying a run wins over a patch or diff: the draft is read-only then,
  // so neither could be accepted or restored. Drop it, leaving the replay's
  // own selection and view alone; the palette effect below restores it.
  useEffect(() => {
    if (!suspended || !overlay) return;
    setOverlay(null);
    setGhostSizes({});
  }, [overlay, setGhostSizes, setOverlay, suspended]);

  // Escape closes a version diff without restoring, as it leaves a replay.
  // It runs in the capture phase so it answers before the composer or any
  // field being typed in; only an open menu or dialog keeps the key.
  const versionDiffOpen = overlay?.kind === "version";
  useEffect(() => {
    if (!versionDiffOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const owner = flowEscapeOwner({
        activeElement: document.activeElement,
        eventElement: event.target instanceof Element ? event.target : null,
        documentRoot: document,
        versionDiffOpen,
        // A replay drops the diff, so the two are never open together.
        replayActive: false,
      });
      if (owner !== "version-diff") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [close, versionDiffOpen]);

  // An overlay can also vanish without close(), when the editor switches to
  // another automation; the palette still comes back as it was.
  useEffect(() => {
    if (overlay || paletteBeforeRef.current === null) return;
    setSidebarCollapsed(paletteBeforeRef.current);
    paletteBeforeRef.current = null;
  }, [overlay, setSidebarCollapsed]);

  // Bring a new proposal or diff into view once its ghosts are measured, so
  // the fit sees the laid-out graph rather than the first guess at it.
  const overlayKey =
    overlay && model.ghostsMeasured
      ? overlay.kind === "patch"
        ? `patch-${overlay.revision}`
        : `version-${overlay.version.id}`
      : null;
  useEffect(() => {
    if (!overlayKey) return;
    return afterLayout(() => fitOverlay(reactFlowRef.current, fitGraph));
  }, [fitGraph, overlayKey, reactFlowRef]);

  return {
    handleNodesChange,
    canvasEdges,
    selectChange,
    routeUpdateNodeData,
    removeProposedNode,
    propose,
    applyDirected,
    accept,
    discard: close,
    showVersion,
    restoreVersion,
  };
}
