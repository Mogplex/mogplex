import { useCallback, type RefObject } from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import {
  graphToCanvas,
  straightenSelectedFlowDraftNodes,
  type FlowCanvasNode,
  type FlowDraftSnapshot,
} from "@/lib/flows/editor";
import { layoutFlowDraft, type FlowLayoutMode } from "@/lib/flows/auto-layout";
import {
  appendFlowDraftNode,
  nudgeSelectedFlowDraftNodes,
  spliceFlowDraftNodeOnEdge,
  type FlowAppendPort,
  type FlowInsertableNodeType,
} from "@/lib/flows/editor-append";
import { getDefaultFlowAgentRole } from "@/lib/flows/graph";
import {
  applyFlowGraphPatch,
  type FlowGraphPatch,
} from "@/lib/flows/graph-patch";
import {
  layoutPatchedDraft,
  placeNodes,
  type NodePositions,
} from "@/lib/flows/graph-patch-layout";
import type {
  Agent,
  FlowActionOperation,
  FlowGraph,
  TriggerEvent,
} from "@/lib/types";
import { FLOW_FIT_VIEW_OPTIONS } from "@/lib/flows/fit-view";

export type FlowGraphOperationsDeps = {
  // Draft state and updater
  draft: FlowDraftSnapshot | null;
  updateDraft: (
    updater: (current: FlowDraftSnapshot) => FlowDraftSnapshot,
    options?: { recordHistory?: boolean; mergeKey?: string | null }
  ) => void;
  // External data
  agents: Agent[] | undefined;
  selectedStartConfigEvent: TriggerEvent | undefined;
  /** Refits the canvas after an automatic layout moves the graph. */
  reactFlowRef?: RefObject<ReactFlowInstance<FlowCanvasNode> | null>;
};

export type FlowGraphOperations = {
  insertNodeOnEdge: (
    edgeId: string,
    type: FlowInsertableNodeType,
    operation?: FlowActionOperation
  ) => boolean;
  appendNodeAfter: (
    nodeId: string,
    type: FlowInsertableNodeType,
    port: FlowAppendPort,
    operation?: FlowActionOperation
  ) => boolean;
  layoutCanvas: (mode: FlowLayoutMode) => boolean;
  tidyCanvasLayout: () => boolean;
  straightenCanvasSelection: () => boolean;
  nudgeCanvasSelection: (delta: { x: number; y: number }) => boolean;
  /**
   * Applies an accepted patch to the draft as one undoable step, with nodes
   * at the positions the pending patch was laid out at.
   */
  applyGraphPatch: (
    patch: FlowGraphPatch,
    positions?: NodePositions | null
  ) => void;
  /** Replaces the draft's graph, as Restore does with a published version. */
  restoreGraph: (graph: FlowGraph) => void;
};

/**
 * Graph-level operations: insert on an edge or after a node, automatic
 * layout, straighten, nudge, apply an assistant patch, restore a version.
 */
export function useFlowGraphOperations(
  deps: FlowGraphOperationsDeps
): FlowGraphOperations {
  const { draft, updateDraft, agents, selectedStartConfigEvent, reactFlowRef } =
    deps;

  const agentDefaults = useCallback(() => {
    const fallbackAgent = agents?.[0] || null;
    return {
      label: fallbackAgent?.name || null,
      agentId: fallbackAgent?.id ?? null,
      role: getDefaultFlowAgentRole(selectedStartConfigEvent),
    };
  }, [agents, selectedStartConfigEvent]);

  const insertNodeOnEdge = useCallback(
    (
      edgeId: string,
      type: FlowInsertableNodeType,
      operation?: FlowActionOperation
    ) => {
      if (!draft) return false;
      const result = spliceFlowDraftNodeOnEdge(
        draft,
        edgeId,
        type,
        type === "agent" ? agentDefaults() : { operation }
      );

      if (!result.changed) return false;
      updateDraft(() => result.snapshot, { mergeKey: "edge-insert-node" });
      return true;
    },
    [agentDefaults, draft, updateDraft]
  );

  const appendNodeAfter = useCallback(
    (
      nodeId: string,
      type: FlowInsertableNodeType,
      port: FlowAppendPort,
      operation?: FlowActionOperation
    ) => {
      if (!draft) return false;
      const result = appendFlowDraftNode(draft, nodeId, type, {
        port,
        operation,
        ...(type === "agent" ? agentDefaults() : {}),
      });
      if (!result.changed) return false;
      updateDraft(() => result.snapshot, { mergeKey: "node-append" });
      return true;
    },
    [agentDefaults, draft, updateDraft]
  );

  const layoutCanvas = useCallback(
    (mode: FlowLayoutMode) => {
      if (!draft) return false;
      const result = layoutFlowDraft(draft, mode);
      if (!result.changed) return false;
      updateDraft(() => result.snapshot, { mergeKey: `graph-layout-${mode}` });
      // Wait for React Flow to take the new positions before framing them.
      requestAnimationFrame(() => {
        void reactFlowRef?.current?.fitView(FLOW_FIT_VIEW_OPTIONS);
      });
      return true;
    },
    [draft, reactFlowRef, updateDraft]
  );

  const tidyCanvasLayout = useCallback(
    () => layoutCanvas("tidy"),
    [layoutCanvas]
  );

  const straightenCanvasSelection = useCallback(() => {
    if (!draft) return false;
    const result = straightenSelectedFlowDraftNodes(draft);
    if (!result.changed) return false;
    updateDraft(() => result.snapshot, { mergeKey: "graph-straighten" });
    return true;
  }, [draft, updateDraft]);

  const nudgeCanvasSelection = useCallback(
    (delta: { x: number; y: number }) => {
      if (!draft) return false;
      const result = nudgeSelectedFlowDraftNodes(draft, delta);
      if (!result.changed) return false;
      updateDraft(() => result.snapshot, { mergeKey: "node-nudge" });
      return true;
    },
    [draft, updateDraft]
  );

  const applyGraphPatch = useCallback(
    (patch: FlowGraphPatch, positions?: NodePositions | null) => {
      updateDraft((current) => {
        const applied = applyFlowGraphPatch(current, patch);
        const layout =
          positions === undefined && patch.added.length > 0
            ? layoutPatchedDraft(current, patch, {})
            : (positions ?? null);
        return {
          ...current,
          nodes: placeNodes(applied.nodes, layout),
          edges: applied.edges,
          selectedNodeId: null,
        };
      });
    },
    [updateDraft]
  );

  const restoreGraph = useCallback(
    (graph: FlowGraph) => {
      updateDraft(
        (current) => ({
          ...current,
          ...graphToCanvas(graph),
          viewport: current.viewport,
          selectedNodeId: null,
        }),
        { mergeKey: "version-restore" }
      );
    },
    [updateDraft]
  );

  return {
    insertNodeOnEdge,
    appendNodeAfter,
    layoutCanvas,
    tidyCanvasLayout,
    straightenCanvasSelection,
    nudgeCanvasSelection,
    applyGraphPatch,
    restoreGraph,
  };
}
