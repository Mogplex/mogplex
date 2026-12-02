import { useMemo, useRef, type RefObject } from "react";
import type {
  FitViewOptions,
  ReactFlowInstance,
  Viewport,
} from "@xyflow/react";
import type { FlowCanvasEdge, FlowCanvasNode } from "@/lib/flows/editor";
import {
  unreachedNodeState,
  type RunReplayFrame,
} from "@/lib/flows/run-replay";
import type { FlowNodeDisplay } from "./node-display";
import type { RunReplayState } from "./use-run-replay";

/**
 * Draw a replay frame onto the canvas: each node's variant and run state come
 * from the run, and every edge says whether the run took it. Proposed nodes
 * (ghost) keep their look. Edges offer no insert button while replaying, and
 * adding a missing error handler is an edit, so it leaves the replay first.
 */
export function decorateReplayNodes(
  nodes: FlowCanvasNode[],
  frame: RunReplayFrame,
  leaveReplay: () => void = () => {}
): FlowCanvasNode[] {
  return nodes.map((node) => {
    const data = node.data as Record<string, unknown>;
    const display = (data.display ?? {}) as Partial<FlowNodeDisplay>;
    if (display.variant === "ghost") return node;
    const state =
      frame.nodes.get(node.id) ?? unreachedNodeState(frame.bypassed);
    const addErrorHandler = display.onAddErrorHandler;
    return {
      ...node,
      data: {
        ...data,
        display: {
          ...display,
          variant: state.variant,
          lastRun: state.lastRun,
          runNote: state.note,
          onAddErrorHandler: addErrorHandler
            ? (nodeId: string, clientX: number, clientY: number) => {
                leaveReplay();
                addErrorHandler(nodeId, clientX, clientY);
              }
            : addErrorHandler,
        },
      },
    };
  });
}

export function decorateReplayEdges(
  edges: FlowCanvasEdge[],
  frame: RunReplayFrame
): FlowCanvasEdge[] {
  return edges.map((edge) => ({
    ...edge,
    data: {
      ...edge.data,
      onInsertMenu: undefined,
      replay: frame.edges.get(edge.id) ?? "untaken",
    },
  }));
}

/**
 * The canvas while a run is replayed, plus what the header's problems chip
 * should add: a node the run failed in that has no error route.
 */
export function useReplayCanvas(
  nodes: FlowCanvasNode[],
  edges: FlowCanvasEdge[],
  replay: Pick<RunReplayState, "active" | "frame" | "endFrame" | "exitReplay">
) {
  const { active, frame, endFrame, exitReplay } = replay;
  return useMemo(() => {
    if (!active) return { nodes, edges, problems: [] as string[] };
    const failedNodeId = endFrame.failedStep?.nodeId;
    const failedNode = nodes.find((node) => node.id === failedNodeId);
    const failedDisplay = failedNode?.data.display as
      | Partial<FlowNodeDisplay>
      | undefined;
    const problems =
      endFrame.failedStep && failedDisplay?.hasErrorHandler === false
        ? [
            `${endFrame.failedStep.label} failed in this run and has no error handler.`,
          ]
        : [];
    return {
      nodes: decorateReplayNodes(nodes, frame, exitReplay),
      edges: decorateReplayEdges(edges, frame),
      problems,
    };
  }, [active, edges, endFrame, exitReplay, frame, nodes]);
}

/** The canvas's own zoom floor (ReactFlow minZoom in flows-pane.tsx). */
const REPLAY_MIN_ZOOM = 0.1;
const REPLAY_FIT_PADDING = 0.08;

export type ReplayViewport = {
  /** Remember the editor's view before the run takes over the canvas. */
  save: () => void;
  /** Put the remembered view back, or fit the graph if it no longer shows. */
  restore: () => void;
  fit: () => void;
};

type ReplayFlowInstance = ReactFlowInstance<FlowCanvasNode>;

/** True when every node is inside the pane at this viewport. */
function graphFits(
  flow: ReplayFlowInstance,
  pane: HTMLElement | null,
  viewport: Viewport
) {
  const nodes = flow.getNodes();
  if (!pane || nodes.length === 0) return true;
  const bounds = flow.getNodesBounds(nodes);
  const { width, height } = pane.getBoundingClientRect();
  const left = bounds.x * viewport.zoom + viewport.x;
  const top = bounds.y * viewport.zoom + viewport.y;
  return (
    left >= 0 &&
    top >= 0 &&
    left + bounds.width * viewport.zoom <= width &&
    top + bounds.height * viewport.zoom <= height
  );
}

/**
 * Keeps the editor's view across a replay: the run fits the graph to the
 * smaller canvas, and leaving it restores the view from before. A remembered
 * view that would leave part of the graph outside the pane is replaced by a
 * fit, so the editor never comes back clipped.
 */
export function useReplayViewport(
  flowRef: RefObject<ReplayFlowInstance | null>,
  paneRef: RefObject<HTMLElement | null>,
  fitOptions: FitViewOptions<FlowCanvasNode>
): ReplayViewport {
  const savedRef = useRef<Viewport | null>(null);
  return useMemo(() => {
    // The editor's fit stops zooming out at 0.75; a replay has to show the
    // whole run, so it may zoom out as far as the canvas allows, with a
    // tighter margin so the nodes stay legible.
    const fit = () => {
      void flowRef.current?.fitView({
        ...fitOptions,
        padding: REPLAY_FIT_PADDING,
        minZoom: REPLAY_MIN_ZOOM,
      });
    };
    return {
      fit,
      save: () => {
        savedRef.current = flowRef.current?.getViewport() ?? null;
      },
      restore: () => {
        const flow = flowRef.current;
        const saved = savedRef.current;
        savedRef.current = null;
        if (!flow || !saved || !graphFits(flow, paneRef.current, saved)) {
          fit();
          return;
        }
        void flow.setViewport(saved);
      },
    };
  }, [fitOptions, flowRef, paneRef]);
}
