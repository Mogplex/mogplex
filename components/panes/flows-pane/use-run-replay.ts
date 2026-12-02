import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildAutomationEditorHref,
  buildAutomationRunHref,
  readAutomationRunId,
} from "@/lib/automations-route";
import { shouldIgnoreCanvasShortcut } from "@/lib/flows/canvas-shortcuts";
import type { FlowCanvasEdge } from "@/lib/flows/editor";
import {
  buildReplayLogs,
  buildReplaySteps,
  replayFrame,
} from "@/lib/flows/run-replay";
import type { FlowRunDetail, FlowRunRecord } from "@/lib/types";
import type { ReplayViewport } from "./run-replay-canvas";

export type ReplayDrawerTab = "runs" | "steps" | "logs" | "output";
export type ReplayInspectorTab = "run" | "config";

type UseRunReplayParams = {
  /** Set on the Automations route; the workspace pane keeps the URL alone. */
  flowId: string | undefined;
  /** The run named by `/automations/[flowId]/runs/[runId]`. */
  routeRunId: string | undefined;
  scope: string | undefined;
  selectedFlowId: string | null;
  selectedRunId: string | null;
  setSelectedRunId: (runId: string | null) => void;
  setActiveFlowTab: (tab: string) => void;
  flowRuns: FlowRunRecord[];
  runDetail: FlowRunDetail | null;
  runDetailError: unknown;
  edges: FlowCanvasEdge[];
  selectCanvasNode: (nodeId: string) => void;
  /** The canvas viewport, kept across a replay (see useReplayViewport). */
  viewport: ReplayViewport;
};

function writeLocation(href: string) {
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === href) return;
  window.history.pushState(window.history.state, "", href);
}

/**
 * Run replay: picking a run makes the canvas show that run. It owns which
 * run is replayed, the scrubber position, the drawer and inspector tabs, and
 * keeps `/automations/[flowId]/runs/[runId]` in step without remounting the
 * editor, so leaving the run returns to the same draft.
 */
export function useRunReplay(params: UseRunReplayParams) {
  const {
    flowId,
    routeRunId,
    scope,
    selectedFlowId,
    selectedRunId,
    setSelectedRunId,
    setActiveFlowTab,
    flowRuns,
    runDetail,
    runDetailError,
    edges,
    selectCanvasNode,
    viewport,
  } = params;
  const [cursor, setCursor] = useState<number | null>(null);
  const [drawerTab, setDrawerTab] = useState<ReplayDrawerTab>("runs");
  const [drawerExpanded, setDrawerExpanded] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<ReplayInspectorTab>("run");
  const [detailsOpen, setDetailsOpen] = useState(false);
  // The palette folds to a strip while replaying, without changing the
  // collapsed state the editor remembers.
  const [paletteCollapsed, setPaletteCollapsed] = useState(true);
  const onRoute = Boolean(flowId && scope);

  const enterRun = useCallback(
    (runId: string) => {
      setSelectedRunId(runId);
      setCursor(null);
      setDrawerExpanded(true);
      setInspectorTab("run");
      setPaletteCollapsed(true);
      if (onRoute && flowId && scope)
        writeLocation(buildAutomationRunHref(scope, flowId, runId));
    },
    [flowId, onRoute, scope, setSelectedRunId]
  );

  const exitReplay = useCallback(() => {
    setSelectedRunId(null);
    setDetailsOpen(false);
    setActiveFlowTab("editor");
    if (onRoute && flowId && scope)
      writeLocation(buildAutomationEditorHref(scope, flowId));
  }, [flowId, onRoute, scope, setActiveFlowTab, setSelectedRunId]);

  // A run link opens straight into replay once its automation is selected
  // (selecting a flow clears the run, so this has to come after).
  const appliedRouteRunRef = useRef<string | null>(null);
  useEffect(() => {
    if (!routeRunId || !flowId || selectedFlowId !== flowId) return;
    if (appliedRouteRunRef.current === routeRunId) return;
    appliedRouteRunRef.current = routeRunId;
    setSelectedRunId(routeRunId);
  }, [flowId, routeRunId, selectedFlowId, setSelectedRunId]);

  // Back and forward move in and out of runs the same way.
  useEffect(() => {
    if (!onRoute) return;
    const syncRunFromLocation = () => {
      setSelectedRunId(readAutomationRunId(window.location.pathname));
      setCursor(null);
    };
    window.addEventListener("popstate", syncRunFromLocation);
    return () => window.removeEventListener("popstate", syncRunFromLocation);
  }, [onRoute, setSelectedRunId]);

  // The list's summary draws the canvas at once; the detail adds model calls.
  const detail =
    runDetail && selectedRunId && runDetail.id === selectedRunId
      ? runDetail
      : null;
  const run: FlowRunRecord | null = useMemo(
    () =>
      detail ??
      flowRuns.find((candidate) => candidate.id === selectedRunId) ??
      null,
    [detail, flowRuns, selectedRunId]
  );
  const aiCalls = detail?.ai_calls ?? null;
  const steps = useMemo(
    () =>
      run ? buildReplaySteps({ ...run, ai_calls: aiCalls ?? undefined }) : [],
    [aiCalls, run]
  );
  const runFinished = Boolean(
    run && run.status !== "running" && run.status !== "pending"
  );
  const frame = useMemo(
    () => replayFrame(edges, steps, cursor ?? steps.length, runFinished),
    [cursor, edges, runFinished, steps]
  );
  const logs = useMemo(
    () =>
      run
        ? buildReplayLogs({ ...run, ai_calls: aiCalls ?? undefined }, steps)
        : [],
    [aiCalls, run, steps]
  );
  const endFrame = useMemo(
    () => replayFrame(edges, steps, steps.length, runFinished),
    [edges, runFinished, steps]
  );

  // Opening a failed run selects the node that failed, so the inspector
  // starts on what went wrong.
  const focusedRunRef = useRef<string | null>(null);
  const failedNodeId = endFrame.failedStep?.nodeId ?? null;
  useEffect(() => {
    if (!selectedRunId) {
      focusedRunRef.current = null;
      return;
    }
    if (steps.length === 0 || focusedRunRef.current === selectedRunId) return;
    focusedRunRef.current = selectedRunId;
    if (failedNodeId) selectCanvasNode(failedNodeId);
  }, [failedNodeId, selectCanvasNode, selectedRunId, steps.length]);

  const active = Boolean(selectedRunId);

  useEffect(() => {
    if (!active || detailsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target instanceof Element ? event.target : null;
      if (shouldIgnoreCanvasShortcut(document.activeElement, target, document))
        return;
      exitReplay();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, detailsOpen, exitReplay]);

  // Entering a run, and opening or closing the drawer, resize the canvas: fit
  // the graph once the layout has settled. Leaving the run puts back the view
  // the editor had before it, once the palette and runs strip are back.
  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  });
  const lastLayoutRef = useRef<string | null>(null);
  const layoutKey = active ? `replay:${drawerExpanded}` : "editor";
  useEffect(() => {
    const previous = lastLayoutRef.current;
    lastLayoutRef.current = layoutKey;
    if (previous === null || previous === layoutKey) return;
    if (previous === "editor") viewportRef.current.save();
    const settle = layoutKey === "editor" ? "restore" : "fit";
    let second: number | null = null;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => viewportRef.current[settle]());
    });
    return () => {
      cancelAnimationFrame(first);
      if (second !== null) cancelAnimationFrame(second);
    };
  }, [layoutKey]);

  return {
    active,
    runId: selectedRunId,
    run,
    aiCalls,
    loadError: active && !run && runDetailError ? runDetailError : null,
    steps,
    frame,
    endFrame,
    logs,
    setCursor,
    drawerTab,
    setDrawerTab,
    drawerExpanded,
    setDrawerExpanded,
    inspectorTab,
    setInspectorTab,
    detailsOpen,
    paletteCollapsed: Boolean(selectedRunId) && paletteCollapsed,
    setPaletteCollapsed,
    setDetailsOpen,
    enterRun,
    exitReplay,
  };
}

export type RunReplayState = ReturnType<typeof useRunReplay>;
