import { useMemo } from "react";
import {
  draftToGraph,
  type FlowCanvasEdge,
  type FlowCanvasNode,
  type FlowDraftSnapshot,
} from "@/lib/flows/editor";
import {
  eventLabel,
  FAILURE_HANDLE_ID,
  getStartConfig,
} from "@/lib/flows/graph";
import { detectFlowLayoutDirection } from "@/lib/flows/auto-layout";
import { nodeHasErrorPort } from "@/lib/flows/editor-append";
import {
  agentNodeContract,
  nodeLastRun,
  repositoryScopeLabel,
} from "@/lib/flows/node-presentation";
import type {
  Agent,
  FlowAgentHarness,
  FlowAgentNodeRole,
  FlowGraph,
  FlowRunRecord,
  Repo,
} from "@/lib/types";
import type { FlowContextMenuState, FlowRenderableEdgeData } from "./types";
import { FlowSemanticEdge } from "./edge-component";
import type { FlowNodeDisplay } from "./node-display";

type EdgeDecoration = {
  label: string | null;
  tone: FlowRenderableEdgeData["tone"];
};

/**
 * Edges carry no labels: each node labels its own ports in its footer. Error
 * routes are drawn dashed.
 */
function describeEdge(edge: FlowCanvasEdge): EdgeDecoration {
  if (edge.sourceHandle === FAILURE_HANDLE_ID) {
    return { label: null, tone: "danger" };
  }
  return { label: null, tone: "default" };
}

export interface FlowDerivedCanvasParams {
  draft: FlowDraftSnapshot | null;
  triggerAccountLabel: string | undefined;
  selectedStartConfig: ReturnType<typeof getStartConfig> | null;
  repos: Repo[];
  contextMenu: FlowContextMenuState | null;
  openEdgeContextMenu: (edgeId: string, x: number, y: number) => void;
  /** Opens the node picker for a node's error port. */
  openErrorHandlerMenu: (nodeId: string, x: number, y: number) => void;
  agents: Agent[] | undefined;
  latestFlowRun: FlowRunRecord | null;
}

export interface FlowDerivedCanvasResult {
  renderedCanvasNodes: FlowCanvasNode[];
  currentTriggerNode: FlowCanvasNode | null;
  /** The trigger summary the automation inspector shows. */
  currentTriggerLabel: string;
  currentTriggerProvider: string;
  sandboxTestRepos: Repo[];
  hasCanvasSelection: boolean;
  contextMenuPosition: { left: number; top: number } | null;
  edgeTypes: { semantic: typeof FlowSemanticEdge };
  renderedEdges: FlowCanvasEdge[];
  draftGraph: FlowGraph | null;
}

export function useFlowDerivedCanvas(
  params: FlowDerivedCanvasParams
): FlowDerivedCanvasResult {
  const {
    draft,
    triggerAccountLabel,
    selectedStartConfig,
    repos,
    contextMenu,
    openEdgeContextMenu,
    openErrorHandlerMenu,
    agents,
    latestFlowRun,
  } = params;

  const triggerRepos = selectedStartConfig?.filter?.repos;
  const renderedCanvasNodes = useMemo(() => {
    if (!draft) return [];
    const direction = detectFlowLayoutDirection(draft.nodes, draft.edges);
    const agentsById = new Map(
      (agents ?? []).map((agent) => [agent.id, agent])
    );
    const errorRouted = new Set(
      draft.edges
        .filter((edge) => edge.sourceHandle === FAILURE_HANDLE_ID)
        .map((edge) => edge.source)
    );
    const scopeLabel = [
      triggerAccountLabel,
      triggerRepos?.length
        ? repositoryScopeLabel(triggerRepos)
        : "All repositories",
    ]
      .filter(Boolean)
      .join(" · ");
    return draft.nodes.map((node: FlowCanvasNode) => {
      const data = node.data as Record<string, unknown>;
      const agent =
        node.type === "agent" && typeof data.agentId === "string"
          ? agentsById.get(data.agentId)
          : undefined;
      const lastRun = nodeLastRun(latestFlowRun, node.id);
      const derived: Partial<FlowNodeDisplay> = {
        ...(lastRun ? { lastRun } : {}),
        direction,
        hasErrorHandler: !nodeHasErrorPort(node) || errorRouted.has(node.id),
        onAddErrorHandler: node.type === "agent" ? openErrorHandlerMenu : null,
        agentContract:
          node.type === "agent"
            ? agentNodeContract({
                harness:
                  (data.harness as FlowAgentHarness | undefined) ?? "mogplex",
                role: (data.role as FlowAgentNodeRole | undefined) ?? "review",
                modelOverride: data.modelOverride as string | null | undefined,
                agentModel: agent?.model,
                skillCount: agent ? (agent.skill_ids?.length ?? 0) : null,
                repos: triggerRepos,
              })
            : null,
        scopeLabel: node.type === "start" ? scopeLabel : null,
      };
      // Facts a caller already attached (a run replay or a proposed patch)
      // keep their variant and run state; the rest is recomputed here.
      const existing =
        data.display && typeof data.display === "object" ? data.display : {};
      const replayedRun =
        "lastRun" in existing && existing.lastRun
          ? { lastRun: existing.lastRun }
          : {};
      return {
        ...node,
        data: {
          ...data,
          display: { ...existing, ...derived, ...replayedRun },
        },
      };
    });
  }, [
    agents,
    draft,
    latestFlowRun,
    openErrorHandlerMenu,
    triggerAccountLabel,
    triggerRepos,
  ]);

  const currentTriggerNode = useMemo(
    () =>
      draft?.nodes.find((node: FlowCanvasNode) => node.type === "start") ??
      null,
    [draft]
  );

  const currentTriggerLabel = useMemo(
    () =>
      selectedStartConfig ? eventLabel(selectedStartConfig.event) : "Trigger",
    [selectedStartConfig]
  );

  const currentTriggerProvider = useMemo(() => {
    switch (selectedStartConfig?.event) {
      case "schedule":
        return selectedStartConfig.scheduleRunAt ? "One-time" : "Cron";
      case "webhook":
        return "Signed webhook";
      case "slack_mention":
        return "Slack";
      case "api":
        return "API";
      default:
        return "GitHub";
    }
  }, [selectedStartConfig?.event, selectedStartConfig?.scheduleRunAt]);

  const sandboxTestRepos = useMemo<Repo[]>(() => {
    const scopedRepoNames = new Set(
      (selectedStartConfig?.filter?.repos || []).map((repo: string) =>
        repo.toLowerCase()
      )
    );
    if (scopedRepoNames.size === 0) return repos;
    const filtered = repos.filter((repo) =>
      scopedRepoNames.has(repo.full_name.toLowerCase())
    );
    return filtered.length > 0 ? filtered : repos;
  }, [repos, selectedStartConfig?.filter?.repos]);

  const hasCanvasSelection = Boolean(
    draft?.selectedNodeId ||
    draft?.nodes.some((node: FlowCanvasNode) => node.selected) ||
    draft?.edges.some((edge: FlowCanvasEdge) => edge.selected)
  );

  const contextMenuPosition = useMemo(() => {
    if (!contextMenu) return null;
    const width = 240;
    const height =
      contextMenu.kind === "node"
        ? 220
        : contextMenu.kind === "edge"
          ? 180
          : 480;
    const padding = 12;
    const rawX = Number.isFinite(contextMenu.x) ? contextMenu.x : padding;
    const rawY = Number.isFinite(contextMenu.y) ? contextMenu.y : padding;
    const maxLeft =
      typeof window === "undefined"
        ? rawX
        : window.innerWidth - width - padding;
    const maxTop =
      typeof window === "undefined"
        ? rawY
        : window.innerHeight - height - padding;
    return {
      left: Math.max(padding, Math.min(rawX, maxLeft)),
      top: Math.max(padding, Math.min(rawY, maxTop)),
    };
  }, [contextMenu]);

  const edgeTypes = useMemo(
    () => ({
      semantic: FlowSemanticEdge,
    }),
    []
  );

  const renderedEdges = useMemo<FlowCanvasEdge[]>(() => {
    if (!draft) return [];

    return draft.edges.map((edge: FlowCanvasEdge) => {
      const { label, tone } = describeEdge(edge);

      return {
        ...edge,
        type: "semantic",
        data: {
          label,
          tone,
          edgeId: edge.id,
          onInsertMenu: openEdgeContextMenu,
        } as Record<string, unknown>,
      };
    });
  }, [draft, openEdgeContextMenu]);

  const draftGraph = useMemo(
    () => (draft ? draftToGraph(draft) : null),
    [draft]
  );

  return {
    renderedCanvasNodes,
    currentTriggerNode,
    currentTriggerLabel,
    currentTriggerProvider,
    sandboxTestRepos,
    hasCanvasSelection,
    contextMenuPosition,
    edgeTypes,
    renderedEdges,
    draftGraph,
  };
}
