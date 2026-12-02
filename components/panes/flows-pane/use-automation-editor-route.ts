import {
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import {
  buildAutomationEditorHref,
  buildAutomationsHref,
} from "@/lib/automations-route";
import { validateFlowGraph } from "@/lib/flows/graph";
import { averageFinishedRun } from "@/lib/flows/run-activity";
import type { FlowGraph, FlowRunRecord } from "@/lib/types";

/**
 * Keeps the editor's selection and its URL (`/[scope]/automations/[flowId]`)
 * in step. The URL wins when it changes (switcher, back/forward); when the
 * editor moves the selection itself (duplicate, delete) the URL follows, and
 * clearing it returns to the list, keeping the open tab. Without `flowId`
 * (the workspace pane) the selection stays local.
 */
export function useAutomationEditorRoute({
  flowId,
  scope,
  selectedFlowId,
  setSelectedFlowId,
  activeTab,
}: {
  flowId: string | undefined;
  scope: string | undefined;
  selectedFlowId: string | null;
  setSelectedFlowId: Dispatch<SetStateAction<string | null>>;
  activeTab: "editor" | "runs";
}) {
  const router = useRouter();
  const lastSelectionRef = useRef(selectedFlowId);

  useEffect(() => {
    if (flowId) setSelectedFlowId(flowId);
  }, [flowId, setSelectedFlowId]);

  useEffect(() => {
    if (lastSelectionRef.current === selectedFlowId) return;
    lastSelectionRef.current = selectedFlowId;
    if (!flowId || !scope || selectedFlowId === flowId) return;
    router.push(
      selectedFlowId
        ? buildAutomationEditorHref(scope, selectedFlowId, {
            tab: activeTab === "runs" ? "runs" : undefined,
          })
        : buildAutomationsHref(scope)
    );
  }, [activeTab, flowId, router, scope, selectedFlowId]);
}

/**
 * What the editor header reports about the open draft: its validation
 * problems and a per-run cost and duration estimate from recent runs.
 */
export function useEditorHeaderModel({
  draftGraph,
  flowRuns,
}: {
  draftGraph: FlowGraph | null;
  flowRuns: FlowRunRecord[];
}) {
  const problems = useMemo(
    () => (draftGraph ? validateFlowGraph(draftGraph).errors : []),
    [draftGraph]
  );
  const estimate = useMemo(() => averageFinishedRun(flowRuns), [flowRuns]);
  return { problems, estimate };
}
