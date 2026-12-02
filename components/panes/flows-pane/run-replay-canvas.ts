import { useMemo } from "react";
import type { FlowCanvasEdge, FlowCanvasNode } from "@/lib/flows/editor";
import type { RunReplayFrame } from "@/lib/flows/run-replay";
import type { FlowNodeDisplay } from "./node-display";
import type { RunReplayState } from "./use-run-replay";

/**
 * Draw a replay frame onto the canvas: each node's variant and run state come
 * from the run, and every edge says whether the run took it. Proposed nodes
 * (ghost) keep their look. Edges offer no insert button while replaying.
 */
export function decorateReplayNodes(
  nodes: FlowCanvasNode[],
  frame: RunReplayFrame
): FlowCanvasNode[] {
  return nodes.map((node) => {
    const data = node.data as Record<string, unknown>;
    const display = (data.display ?? {}) as Partial<FlowNodeDisplay>;
    if (display.variant === "ghost") return node;
    const state = frame.nodes.get(node.id);
    return {
      ...node,
      data: {
        ...data,
        display: {
          ...display,
          variant: state?.variant ?? "skip",
          lastRun: state?.lastRun ?? null,
          runNote: state?.note ?? null,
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
  replay: Pick<RunReplayState, "active" | "frame" | "endFrame">
) {
  const { active, frame, endFrame } = replay;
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
      nodes: decorateReplayNodes(nodes, frame),
      edges: decorateReplayEdges(edges, frame),
      problems,
    };
  }, [active, edges, endFrame, frame, nodes]);
}
