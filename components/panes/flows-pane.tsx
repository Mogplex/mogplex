"use client"
import "@xyflow/react/dist/style.css"
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type RefObject } from "react"
import { useParams } from "next/navigation"
import { useTheme } from "next-themes"
import useSWR from "swr"
import useSWRInfinite from "swr/infinite"
import { Background, BackgroundVariant, Panel, ReactFlow, type ColorMode, type ReactFlowInstance } from "@xyflow/react"
import { useAgents } from "@/hooks/use-agents"
import { useModels } from "@/hooks/use-models"
import { useRepos } from "@/hooks/use-repos"
import { cn } from "@/lib/utils"
import { getActiveTeamRequestHeaders, useActiveTeamId } from "@/components/active-scope-provider"
import { type FlowCanvasEdge, type FlowCanvasNode, type FlowDraftClipboard } from "@/lib/flows/editor"
import type { Flow, PersonalFlowTemplatePage } from "@/lib/types"
import type { FlowRunAction } from "@/lib/flows/run-presentation"
import { FlowRunDetailsDialog } from "./flow-run-details"
import { useAssistantShortcut } from "@/components/flows/flow-assistant-composer"
import { useFlowAssistantPanel } from "@/hooks/use-flow-assistant-panel"
import { automationLifecycle } from "@/lib/flows/automation-list"
import { FLOW_CANVAS_MIN_ZOOM, FLOW_FIT_VIEW_OPTIONS } from "@/lib/flows/fit-view"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { SidebarExpand } from "iconoir-react"
import {
  type AutomationHarnessesResponse,
  FLOW_CANVAS_BACKGROUND, AUTOSAVE_DELAY_MS, PUBLISH_SUCCESS_STATE_MS,
  NODE_TYPES,
  CanvasContextMenu, SaveTemplateDialog, DeleteTemplateDialog, RunsTabContent, ExecutionBar,
  ConditionInspector, ClassifyInspector, ParallelInspector, JoinInspector, DelayInspector, EndInspector,
  EditorHeader, EditorToolbarLegacyBanner,
  SetVariableInspector, TransformInspector, AwaitEventInspector, ActionInspector, NodeLibrarySidebar, AgentInspector, StartInspector,
  useFlowToolbarHeight,
  useFlowSelectionState, useFlowCreateBrowseState, useFlowTemplateState, useFlowChromeState, useFlowSavePublishState, useFlowSandboxTestState, useFlowRunActionsState,
  useFlowSavePublishHandlers, useFlowCrudHandlers, useFlowTemplateHandlers, useFlowCanvasHandlers, useFlowDraftMutations, useFlowContextMenuHandlers, useFlowGraphOperations, useFlowRunHandlers, useFlowTestHandlers, useFlowKeyboardEffects,
  useFlowDerivedSelection, useFlowSlackChannels, useFlowDerivedStatus,
  useFlowDerivedOptions,
  useFlowDerivedRuns,
  useFlowDerivedCanvas,
} from "./flows-pane/index"
import { useFlowAutosave } from "./flows-pane/use-flow-autosave"
import { useAutomationEditorRoute, useEditorHeaderModel } from "./flows-pane/use-automation-editor-route"
import { buildAutomationsHref } from "@/lib/automations-route"
import { FlowInspectorPanel } from "./flows-pane/inspector-panel"
import { FlowLayoutMenuItems } from "./flows-pane/layout-menu"
import { FAILURE_HANDLE_ID } from "@/lib/flows/graph"
import { useRunReplay } from "./flows-pane/use-run-replay"
import { useReplayCanvas, useReplayViewport } from "./flows-pane/run-replay-canvas"
import { ReplayBanner, ReplayDrawer, ReplayPhoneView, replayInspectorTabs } from "./flows-pane/run-replay-view"
import { useFlowGraphOverlayModel } from "./flows-pane/use-flow-graph-overlay"
import { useFlowGraphOverlayActions } from "./flows-pane/use-flow-graph-overlay-actions"
import { useFlowPatchSurfaces } from "./flows-pane/flow-patch-surfaces"
import { LIFECYCLE_LABEL } from "./flows-pane/editor-header-status"
import { useInspectorReveal } from "./flows-pane/use-inspector-reveal"
import { inspectorRevealReason } from "@/lib/flows/inspector-reveal"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { PhoneEditorHeader } from "./flows-pane/phone-editor-header"
import { PhoneCanvasChrome, placeGraphForPhone } from "./flows-pane/phone-canvas-chrome"
import { CanvasZoomPill } from "./flows-pane/canvas-zoom"
import { useRailWidth } from "./flows-pane/use-rail-width"
import "./flows-pane/flows-phone.css"

const NO_FLOWS: Flow[] = []
const NO_EDGES: FlowCanvasEdge[] = []

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || `API error: ${response.status}`)
  }
  return response.json()
}

/**
 * Focus the editor on a mousedown inside it, but not on one from a portaled
 * menu or popover (React routes those through here too): moving focus would
 * dismiss the menu before its click lands.
 */
function focusOnOwnMouseDown(event: ReactMouseEvent<HTMLElement>, ref: RefObject<HTMLElement | null>) {
  if (event.target instanceof Node && event.currentTarget.contains(event.target)) ref.current?.focus()
}

/**
 * The automation editor. On the Automations route it edits the automation in
 * the URL (`flowId`), replaying `runId` when a run link opened it; as a
 * workspace pane it keeps its own selection.
 */
export function FlowsPane({ flowId, runId }: { flowId?: string; runId?: string } = {}) {
  const { scope } = useParams<{ scope: string }>()
  const { resolvedTheme } = useTheme()
  const canvasColorMode: ColorMode = resolvedTheme === "dark" ? "dark" : "light"
  // Phone (board option A, with the compact shell below 1024px): the canvas
  // pans and zooms but is not edited.
  const phone = useIsCompactShell()
  const activeTeamId = useActiveTeamId()
  const harnessesKey = activeTeamId
    ? `/api/automations/harnesses?team=${encodeURIComponent(activeTeamId)}`
    : "/api/automations/harnesses"
  const {
    data: harnessesResponse,
    error: harnessesError,
    isLoading: harnessesLoading,
  } = useSWR<AutomationHarnessesResponse>(
    harnessesKey,
    async (url: string) => {
      const response = await fetch(url, {
        headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || `API error: ${response.status}`)
      }
      return response.json()
    },
  )
  const { data: flows, mutate: mutateFlows, isLoading } = useSWR<import("@/lib/types").Flow[]>("/api/flows", fetcher)
  const {
    setSize: setPersonalTemplatePageCount,
    mutate: mutatePersonalTemplates,
  } = useSWRInfinite<PersonalFlowTemplatePage>(
    (_pageIndex, previousPage) => {
      if (previousPage && !previousPage.next_cursor) return null
      return previousPage?.next_cursor
        ? `/api/flows/templates?cursor=${encodeURIComponent(previousPage.next_cursor)}`
        : "/api/flows/templates"
    },
    fetcher,
  )
  const {
    data: teamTemplatePages,
    setSize: setTeamTemplatePageCount,
    mutate: mutateTeamTemplates,
  } = useSWRInfinite<PersonalFlowTemplatePage>(
    (_pageIndex, previousPage) => {
      if (!activeTeamId || (previousPage && !previousPage.next_cursor)) return null
      const scopeQuery = `team_scope=${encodeURIComponent(activeTeamId)}`
      return previousPage?.next_cursor
        ? `/api/flows/templates?${scopeQuery}&cursor=${encodeURIComponent(previousPage.next_cursor)}`
        : `/api/flows/templates?${scopeQuery}`
    },
    async (url: string) => {
      const response = await fetch(url, {
        headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || `API error: ${response.status}`)
      }
      return response.json()
    },
  )
  const teamTemplatesCanWrite = teamTemplatePages?.[0]?.can_write !== false
  const { data: installations } = useSWR<import("./flows-pane/types").Installation[]>("/api/github/installations", fetcher)
  const { data: slackInstallationsResponse } = useSWR<{
    installations: import("./flows-pane/types").SlackInstallation[]
  }>("/api/integrations/slack/installations", fetcher)
  const { agents } = useAgents()
  const { repos } = useRepos()
  const { models, defaultModelId, hiddenModelIds, isLoading: modelsLoading } = useModels("automations")

  // State hooks
  const {
    selectedFlowId, setSelectedFlowId, selectedFlow, mutateSelectedFlow,
    selectedRunId, setSelectedRunId, flowRunsResponse, mutateFlowRuns,
    selectedRunDetailResponse, selectedRunDetailError, selectedRunDetailLoading,
    mutateSelectedRunDetail, activeFlowTab, setActiveFlowTab,
  } = useFlowSelectionState()
  useAutomationEditorRoute({ flowId, scope, selectedFlowId, setSelectedFlowId, activeTab: activeFlowTab })
  const { createInstallationId, createRepository, setIsCreating } = useFlowCreateBrowseState({ installations })
  const visibleFlows = flows ?? NO_FLOWS
  const {
    setTemplatePickerOpen, saveTemplateOpen, setSaveTemplateOpen,
    saveTemplateName, setSaveTemplateName, saveTemplateScope, setSaveTemplateScope,
    savingTemplate, setSavingTemplate, templateDeleteTarget, setTemplateDeleteTarget,
    deletingTemplate, setDeletingTemplate,
  } = useFlowTemplateState()
  const {
    sidebarCollapsed, setSidebarCollapsed, inspectorCollapsed, setInspectorCollapsed,
    panelWidth, setPanelWidth,
    contextMenu, setContextMenu, spacePanActive, rightSheetAnimateOpen, setRightSheetAnimateOpen,
  } = useFlowChromeState()
  const {
    history, setHistory, baselineDraft, setBaselineDraft, saving, setSaving, saveStatus, setSaveStatus,
    saveError, setSaveError, savedInSessionFlowId, setSavedInSessionFlowId, publishing, setPublishing,
    publishSucceeded, setPublishSucceeded, draft, dirty, canUndo, canRedo, historyMergeRef,
    autosaveTimeoutRef, publishStateTimeoutRef, autosaveAttemptSignatureRef, hydratedFlowIdRef, draftSignatureRef,
  } = useFlowSavePublishState({ selectedFlow, setContextMenu })
  const { activeRunActionsRef, activeRunActions, setActiveRunActions, reviewFindingIssueActionId, setReviewFindingIssueActionId } = useFlowRunActionsState()
  // A replayed run is read-only: selection and the view still move, edits do not.
  // The assistant edits the draft, so it waits for the replay to end.
  const draftReadOnly = Boolean(selectedRunId)
  const assistantPanelOpen = useFlowAssistantPanel((s) => s.open) && !draftReadOnly
  const toggleAssistantPanel = useFlowAssistantPanel((s) => s.toggleOpen)
  const setAssistantPanelOpen = useFlowAssistantPanel((s) => s.setOpen)
  const {
    sandboxTestRepoId, setSandboxTestRepoId, sandboxTestNodeId, setSandboxTestNodeId,
    sandboxTestResult, setSandboxTestResult, sandboxTestError, setSandboxTestError,
    sandboxTestRunning, setSandboxTestRunning, triggerTestRunning, setTriggerTestRunning,
    webhookSecretGeneratingRef, webhookSecretGenerating, setWebhookSecretGenerating,
    generatedWebhookSecretState, setGeneratedWebhookSecretState, generatedWebhookSecret,
  } = useFlowSandboxTestState({ selectedFlowId })

  // An assistant patch or version diff drawn over the draft; the draft itself is untouched.
  const overlayModel = useFlowGraphOverlayModel(draft, selectedFlowId)
  // A version diff is read-only like a replay: no edits from the palette, menus or keys.
  const editsLocked = draftReadOnly || overlayModel.overlay?.kind === "version"
  const canvasLocked = editsLocked || phone

  // Derived value hooks
  const derivedSelection = useFlowDerivedSelection({
    draft: overlayModel.selectionDraft, selectedFlow, agents, installations, slackInstallationsResponse, scope,
  })
  // Slack channels page through the team id of the selected action/start node,
  // so the SWR key must derive from the selection, not the draft's start node.
  const { slackChannels, slackChannelsLoading, slackChannelsHaveMore, slackChannelsLoadingMore,
    slackChannelPageCount, setSlackChannelPageCount } = useFlowSlackChannels({
    selectedSlackTeamId: derivedSelection.selectedSlackTeamId, fetcher,
  })
  const derivedStatus = useFlowDerivedStatus({
    draft, selectedFlow, selectedFlowId, dirty, saveStatus, saveError,
    savedInSessionFlowId, publishing, publishSucceeded,
  })
  const derivedOptions = useFlowDerivedOptions({
    draft, models, defaultModelId, hiddenModelIds, modelsLoading,
    selectedAgentModelOverride: derivedSelection.selectedAgentNode?.data.modelOverride,
  })
  const derivedRuns = useFlowDerivedRuns({ flowRunsResponse, selectedRunId })
  // Stable, so the derived canvas memoises nodes and edges across renders.
  const openErrorHandlerMenu = useCallback((nodeId: string, x: number, y: number) => setContextMenu({
    kind: "append", x, y, flowPosition: null, nodeId, nodeType: null, edgeId: null, appendPort: "error",
  }), [setContextMenu])
  const openEdgeInsertMenu = useCallback((edgeId: string, x: number, y: number) => setContextMenu({
    kind: "edge", x, y, flowPosition: null, nodeId: null, nodeType: null, edgeId,
  }), [setContextMenu])
  const derivedCanvas = useFlowDerivedCanvas({
    draft: overlayModel.viewDraft, triggerAccountLabel: derivedSelection.triggerAccountLabel,
    selectedStartConfig: derivedSelection.selectedStartConfig, repos, contextMenu,
    openEdgeContextMenu: openEdgeInsertMenu,
    openErrorHandlerMenu, agents, latestFlowRun: derivedRuns.latestFlowRun,
  })

  const { selectedNode, selectedStartConfig, selectedAgentNode, selectedStartNode, selectedActionNode,
    selectedConditionNode, selectedClassifyNode, selectedParallelNode, selectedJoinNode, selectedDelayNode,
    selectedAwaitEventNode, selectedSetVariableNode, selectedTransformNode, selectedEndNode,
    selectedAgentDefinition, triggerInstallationIds, slackInstallations,
    slackConnectionsHref, apiKeysSettingsHref, selectedSlackTeamId } = derivedSelection
  const { primaryModifierLabel, saveStatusTitle, saveStatusAnnouncement, hasUnpublishedGraphChanges,
    shouldPublishLatestDraft, primaryActionLabel } = derivedStatus
  const { availableModelOptions, enabledModelIds, quickReplaceFlowModelId, quickReplaceFlowModelName,
    canQuickReplaceFlowModel, effectiveLegacyAgentNodes } = derivedOptions
  const { flowRuns, latestFlowRun, latestFlowRunStatus, selectedRunSummary } = derivedRuns
  const { renderedCanvasNodes, currentTriggerNode, currentTriggerLabel, currentTriggerProvider,
    sandboxTestRepos, hasCanvasSelection, contextMenuPosition, edgeTypes, renderedEdges } = derivedCanvas
  const { draftGraph } = overlayModel

  // Narrow panes show the inspector as an overlay that opens on selection;
  // "Back to automation" keeps it open on the automation's own settings.
  const [automationSheetOpen, setAutomationSheetOpen] = useState(false)
  if (selectedNode && automationSheetOpen) setAutomationSheetOpen(false)
  // A phone has no docked panel, so a version diff or patch review opens the sheet.
  const inspectorOpen = Boolean(selectedFlow && (selectedNode || automationSheetOpen || (phone && overlayModel.overlay)))
  const rightSheetOpen = inspectorOpen
  // A version diff, pending patch or replay holds its way out in the inspector,
  // so it shows while one is open; the saved preference comes back after.
  const inspectorReveal = useInspectorReveal({ preference: inspectorCollapsed, setPreference: setInspectorCollapsed,
    reason: inspectorRevealReason({ overlayKind: overlayModel.overlay?.kind ?? null, replaying: draftReadOnly }) })
  const inspectorDockCollapsed = inspectorReveal.collapsed && !rightSheetOpen
  const selectedRunDetail = selectedRunDetailResponse?.run ?? null

  // Handler hooks
  const { persistFlow, publishFlow, toggleFlowStatus, undoDraft, redoDraft } = useFlowSavePublishHandlers({
    setHistory, setBaselineDraft, setSaving, setSaveStatus, setSaveError, setSavedInSessionFlowId,
    setPublishing, setPublishSucceeded, autosaveTimeoutRef, publishStateTimeoutRef,
    autosaveAttemptSignatureRef, hydratedFlowIdRef, draftSignatureRef, historyMergeRef, selectedFlow, draft, dirty, publishing, saving,
    activeTeamId, mutateFlows, mutateSelectedFlow, publishSuccessStateMs: PUBLISH_SUCCESS_STATE_MS,
  })
  const { duplicateSelectedFlow, deleteSelectedFlow } = useFlowCrudHandlers({
    createInstallationId, createRepository, setIsCreating, setSelectedFlowId, setTemplatePickerOpen, selectedFlow, activeTeamId, mutateFlows,
  })
  const { saveSelectedFlowAsTemplate, deleteSavedTemplate } = useFlowTemplateHandlers({
    saveTemplateName, saveTemplateScope, savingTemplate, setSavingTemplate, setSaveTemplateOpen,
    setTemplatePickerOpen, templateDeleteTarget, setTemplateDeleteTarget, deletingTemplate,
    setDeletingTemplate, setPersonalTemplatePageCount, setTeamTemplatePageCount, mutatePersonalTemplates,
    mutateTeamTemplates, selectedFlow, draft, dirty, activeTeamId, persistFlow,
  })
  const editorRef = useRef<HTMLElement | null>(null)
  const paneGridRef = useRef<HTMLDivElement | null>(null)
  const editorToolbarRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null)
  const reactFlowRef = useRef<ReactFlowInstance<FlowCanvasNode, FlowCanvasEdge> | null>(null)
  const fittedFlowIdRef = useRef<string | null>(null)
  const contextMenuRef = useRef<HTMLDivElement | null>(null)
  const canvasClipboardRef = useRef<FlowDraftClipboard | null>(null)
  const canvasPasteCountRef = useRef(0)
  // A placement asked for while the canvas tab is hidden (leaving a replay
  // through Runs) waits until the canvas is visible again and has a width.
  const pendingPhonePlacement = useRef<ReactFlowInstance<FlowCanvasNode> | null>(null)
  const fitGraphForPhone = useCallback((instance: ReactFlowInstance<FlowCanvasNode>) => {
    const width = canvasRef.current?.clientWidth ?? 0
    if (width === 0) { pendingPhonePlacement.current = instance; return }
    pendingPhonePlacement.current = null
    placeGraphForPhone(instance, width)
  }, [])
  const { updateDraft, handleFlowNameChange, onNodesChange, onEdgesChange, onConnect, onSelectionChange,
    updateNodeData, updateTriggerInstallations } = useFlowCanvasHandlers({
    setHistory, historyMergeRef, selectedFlow, reactFlowRef, fittedFlowIdRef, hydratedFlowIdRef,
    installations, selectedStartNode, readOnly: draftReadOnly, fitGraph: phone ? fitGraphForPhone : undefined,
  })
  const { getDefaultInsertionPosition, addNode, selectCanvasNode, applyTriggerPreset, deleteSelectedNode,
    deleteSelectedCanvasItems, duplicateSelectedCanvasItems, duplicateContextMenuNode, deleteContextMenuNode,
    copySelectedCanvasItems, cutSelectedCanvasItems, pasteCanvasItems, clearCanvasSelection, selectAllCanvasAgents } = useFlowDraftMutations({
    draft, updateDraft, updateNodeData, agents, selectedStartConfigEvent: selectedStartConfig?.event,
    currentTriggerNode, selectedNode, reactFlowRef, canvasClipboardRef, canvasPasteCountRef,
  })
  const { closeContextMenu, resolveContextMenuPoint, openCanvasContextMenu, openNodeContextMenu,
    openEdgeContextMenu, openAppendMenuForSelection, handlePaneContextMenu, runContextMenuAction } = useFlowContextMenuHandlers({
    setContextMenu, updateDraft, editorRef, canvasRef, reactFlowRef,
  })
  const { insertNodeOnEdge, appendNodeAfter, layoutCanvas, tidyCanvasLayout, straightenCanvasSelection, nudgeCanvasSelection,
    applyGraphPatch, restoreGraph } = useFlowGraphOperations({
    draft, updateDraft, agents, selectedStartConfigEvent: selectedStartConfig?.event, reactFlowRef,
  })
  const overlayActions = useFlowGraphOverlayActions({ model: overlayModel, renderedEdges, updateDraft, onNodesChange, applyGraphPatch, restoreGraph, sidebarCollapsed, setSidebarCollapsed, reactFlowRef, suspended: draftReadOnly, fitGraph: phone ? fitGraphForPhone : undefined })
  const inspectorUpdateNodeData = overlayActions.routeUpdateNodeData(updateNodeData)
  const inspectorDeleteNode = () => { if (overlayModel.selectedNodeProposed && selectedNode) overlayActions.removeProposedNode(selectedNode.id); else deleteSelectedNode() }
  const { runFlowJobAction, createReviewFindingIssue } = useFlowRunHandlers({
    activeRunActionsRef, setActiveRunActions, reviewFindingIssueActionId, setReviewFindingIssueActionId,
    selectedRunDetail, mutateFlowRuns, mutateFlows, mutateSelectedRunDetail,
  })
  const replayViewport = useReplayViewport(reactFlowRef, canvasRef, FLOW_FIT_VIEW_OPTIONS, phone ? fitGraphForPhone : undefined)
  useEffect(() => {
    const instance = pendingPhonePlacement.current
    if (!phone || activeFlowTab !== "editor" || !instance) return
    const frame = requestAnimationFrame(() => fitGraphForPhone(instance))
    return () => cancelAnimationFrame(frame)
  }, [phone, activeFlowTab, fitGraphForPhone])
  const replay = useRunReplay({ flowId, routeRunId: runId, scope, selectedFlowId, selectedRunId, setSelectedRunId, setActiveFlowTab, flowRuns,
    runDetail: selectedRunDetail, runDetailError: selectedRunDetailError, edges: draft?.edges ?? NO_EDGES, selectCanvasNode,
    viewport: replayViewport, focusFailedNode: !phone })
  // At the rail width the library starts as its strip; expanding it there
  // lasts until the window leaves that width.
  const rail = useRailWidth()
  const [railPaletteOpen, setRailPaletteOpen] = useState(false)
  useEffect(() => { if (!rail) setRailPaletteOpen(false) }, [rail])
  const paletteCollapsed = rail ? !railPaletteOpen || sidebarCollapsed : sidebarCollapsed
  const replayCanvas = useReplayCanvas(renderedCanvasNodes, overlayActions.canvasEdges, replay)
  const replayRetry = { activeRunActions, onRunAction: (jobId: string, action: FlowRunAction) => { void runFlowJobAction(jobId, action) } }
  const { runAutomationSandboxTest, generateWebhookSecret, copyWebhookValue, runTriggerTest } = useFlowTestHandlers({
    sandboxTestRepoId, setSandboxTestRunning, setSandboxTestResult, setSandboxTestError,
    webhookSecretGeneratingRef, setWebhookSecretGenerating, setGeneratedWebhookSecretState, setTriggerTestRunning,
    selectedFlow, activeTeamId, mutateFlows, mutateSelectedFlow, mutateFlowRuns,
  })
  // Effects
  useFlowToolbarHeight(editorToolbarRef, paneGridRef, Boolean(selectedFlow && draft))
  useEffect(() => {
    inspectorScrollRef.current?.scrollTo({ top: 0 })
  }, [selectedFlow?.id, selectedNode?.id])
  useEffect(() => {
    if (flowId) return
    if (selectedFlowId && visibleFlows.some((f) => f.id === selectedFlowId)) return
    setSelectedFlowId(visibleFlows[0]?.id ?? null)
  }, [flowId, selectedFlowId, setSelectedFlowId, visibleFlows])

  useEffect(() => {
    if (!rightSheetOpen) { setRightSheetAnimateOpen(false); return }
    const raf = requestAnimationFrame(() => setRightSheetAnimateOpen(true))
    return () => cancelAnimationFrame(raf)
  }, [rightSheetOpen, setRightSheetAnimateOpen])

  // Refit when the assistant opens; selecting a node never moves the view.
  useEffect(() => {
    if (!assistantPanelOpen || !selectedFlowId || phone) return
    const flowId = selectedFlowId
    let fitRaf: number | null = null
    const layoutRaf = requestAnimationFrame(() => {
      fitRaf = requestAnimationFrame(() => {
        if (hydratedFlowIdRef.current === flowId) void reactFlowRef.current?.fitView(FLOW_FIT_VIEW_OPTIONS)
      })
    })
    return () => { cancelAnimationFrame(layoutRaf); if (fitRaf !== null) cancelAnimationFrame(fitRaf) }
  }, [assistantPanelOpen, phone, selectedFlowId])

  useEffect(() => {
    if (!selectedAgentNode || selectedAgentNode.data.autofixSandbox !== true) {
      setSandboxTestNodeId(null); setSandboxTestResult(null); setSandboxTestError(null); return
    }
    if (sandboxTestNodeId !== selectedAgentNode.id) {
      setSandboxTestNodeId(selectedAgentNode.id); setSandboxTestResult(null); setSandboxTestError(null)
    }
    if (sandboxTestRepos.length > 0 && (!sandboxTestRepoId || !sandboxTestRepos.some((r) => r.id === sandboxTestRepoId))) {
      setSandboxTestRepoId(sandboxTestRepos[0]?.id ?? "")
    }
  }, [sandboxTestNodeId, sandboxTestRepoId, sandboxTestRepos, selectedAgentNode])

  useFlowAutosave({ hasFlow: Boolean(selectedFlow), draft, dirty, saving, publishing, delayMs: AUTOSAVE_DELAY_MS,
    persistFlow, autosaveTimeoutRef, autosaveAttemptSignatureRef, setSaveStatus })

  useFlowKeyboardEffects({
    selectedFlow, selectedRunId: replay.detailsOpen ? selectedRunId : null, readOnly: canvasLocked, activeFlowTab, contextMenu, closeContextMenu, contextMenuRef, canvasRef,
    persistFlow, undoDraft, redoDraft, duplicateSelectedCanvasItems, copySelectedCanvasItems, cutSelectedCanvasItems,
    pasteCanvasItems, selectAllCanvasAgents, clearCanvasSelection, deleteSelectedCanvasItems,
    selectedNodeId: draft?.selectedNodeId ?? null, openAppendMenuForSelection, nudgeCanvasSelection,
  })
  const selectedAgentErrorRouted = Boolean(selectedAgentNode && draft?.edges.some((edge) => edge.source === selectedAgentNode.id && edge.sourceHandle === FAILURE_HANDLE_ID))

  const { problems, estimate } = useEditorHeaderModel({ draftGraph, flowRuns })
  const automationsHref = scope ? buildAutomationsHref(scope) : "/"
  const routeFlowMissing = Boolean(flowId && flows && !flows.some((flow) => flow.id === flowId))
  const configureTrigger = () => { if (currentTriggerNode && !editsLocked) selectCanvasNode(currentTriggerNode.id) }
  const lifecycleLabel = selectedFlow ? LIFECYCLE_LABEL[automationLifecycle(selectedFlow)] : ""
  const { composer, reviewPanel, versionMenu } = useFlowPatchSurfaces({ model: overlayModel, actions: overlayActions, selectedFlow, hasSelectedNode: Boolean(selectedNode),
    assistantOpen: assistantPanelOpen, setAssistantOpen: setAssistantPanelOpen, averageRunCostUsd: estimate.costUsd, slackTeamIds: slackInstallations.map((i) => i.teamId),
    githubConnected: (installations?.length ?? 0) > 0, hasUnpublishedChanges: dirty || hasUnpublishedGraphChanges, lifecycleLabel, replaying: draftReadOnly, sheet: phone })
  const HeaderView = phone ? PhoneEditorHeader : EditorHeader
  useAssistantShortcut(toggleAssistantPanel, Boolean(selectedFlow && draft) && !editsLocked)

  return (
    <div className={cn("flows-pane relative flex h-full min-h-0 flex-col bg-background", phone && "flows-pane-phone")}>
      {selectedFlow && draft ? (
        <>
          <HeaderView headerRef={editorToolbarRef} backHref={automationsHref} newAutomationHref={automationsHref} flows={visibleFlows} selectedFlow={selectedFlow}
            draftName={draft.name} onFlowNameChange={handleFlowNameChange} onSelectFlow={setSelectedFlowId} hasUnpublishedChanges={dirty || hasUnpublishedGraphChanges}
            switcherActions={{ onConfigureTrigger: configureTrigger, onDuplicate: () => void duplicateSelectedFlow(), onDelete: () => void deleteSelectedFlow(),
              onSaveAsTemplate: () => { setSaveTemplateName(selectedFlow.name); setSaveTemplateScope(activeTeamId && teamTemplatesCanWrite ? "team" : "personal"); setTemplatePickerOpen(false); setSaveTemplateOpen(true) } }}
            saveStatus={saveStatus} dirty={dirty} saving={saving} saveStatusTitle={saveStatusTitle} saveStatusAnnouncement={saveStatusAnnouncement} primaryModifierLabel={primaryModifierLabel}
            onPersist={() => void persistFlow({ reason: "manual" })} estimate={estimate} problems={replayCanvas.problems.length > 0 ? [...problems, ...replayCanvas.problems] : problems}
            activeFlowTab={replay.active ? "runs" : activeFlowTab} onTabChange={(tab) => { if (replay.active) replay.exitReplay(); setActiveFlowTab(tab) }} runsCount={flowRuns.length} lastRunStatus={latestFlowRunStatus}
            editingDisabled={editsLocked} editingDisabledTitle={draftReadOnly ? undefined : "Close the version diff to edit"} layoutMenu={<FlowLayoutMenuItems onLayout={(mode) => { layoutCanvas(mode) }} onStraighten={() => straightenCanvasSelection()} />}
            assistantOpen={assistantPanelOpen} onToggleAssistant={() => toggleAssistantPanel()} onRunTest={configureTrigger} publishing={publishing} shouldPublishLatestDraft={shouldPublishLatestDraft}
            primaryActionLabel={primaryActionLabel} onPublish={() => void publishFlow()} onToggleStatus={() => void toggleFlowStatus()} versionMenu={versionMenu} />
          <EditorToolbarLegacyBanner effectiveLegacyAgentNodes={effectiveLegacyAgentNodes} />
        </>
      ) : null}
      {inspectorDockCollapsed && <button type="button" onClick={() => inspectorReveal.setCollapsed(false)} aria-label="Expand inspector" title="Expand inspector" className="flows-inspector-dock-toggle absolute right-3 top-[60px] z-30 size-8 place-items-center rounded-md border border-border bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-foreground/25 hover:text-foreground"><SidebarExpand className="size-4 rotate-180" /></button>}
      <div ref={paneGridRef} style={{ "--flows-panel-width": `${panelWidth}px` } as CSSProperties}
        className={cn("flows-pane-grid grid min-h-0 flex-1", inspectorOpen && "flows-pane-grid-inspector-open", paletteCollapsed && "flows-pane-grid-sidebar-collapsed", inspectorDockCollapsed && "flows-pane-grid-inspector-collapsed")}>
        {phone ? null : <NodeLibrarySidebar sidebarCollapsed={paletteCollapsed} onCollapse={(collapsed) => { if (rail) { setRailPaletteOpen(!collapsed); if (!collapsed) setSidebarCollapsed(false) } else setSidebarCollapsed(collapsed) }} hasTrigger={Boolean(currentTriggerNode)} onApplyTriggerPreset={applyTriggerPreset} onAddNode={addNode} addingDisabled={editsLocked} />}
        <section ref={editorRef} tabIndex={0} onMouseDownCapture={(event) => focusOnOwnMouseDown(event, editorRef)} className="flows-editor-column min-w-0 min-h-0 flex flex-col bg-transparent outline-none">
          {!selectedFlow || !draft ? <div data-testid="flow-editor-placeholder" className="flex h-full flex-col items-center justify-center gap-2 font-sans text-sm text-muted-foreground">{routeFlowMissing ? <><span>This automation does not exist or you no longer have access to it.</span><a href={automationsHref} className="text-foreground underline underline-offset-4">Back to Automations</a></> : flowId || isLoading ? "Loading automation…" : "Select or create a flow to begin."}</div> : (
            <Tabs value={replay.active ? "editor" : activeFlowTab} onValueChange={setActiveFlowTab} className="relative flex min-h-0 flex-1 flex-col gap-0">
              <TabsContent value="editor" forceMount className="flex-1 min-h-0 relative flex flex-col data-[state=inactive]:hidden">
                <div ref={canvasRef} tabIndex={-1} onMouseDownCapture={(event) => focusOnOwnMouseDown(event, canvasRef)} className="relative min-h-0 flex-1 outline-none">
                  <ReactFlow nodes={replayCanvas.nodes} edges={replayCanvas.edges} nodeTypes={NODE_TYPES} edgeTypes={edgeTypes} colorMode={canvasColorMode} panOnDrag={phone || (spacePanActive ? [0, 1] : false)} selectionOnDrag={!phone && !spacePanActive}
                    panActivationKeyCode={null} deleteKeyCode={null} nodesDraggable={!canvasLocked} nodesConnectable={!canvasLocked} onPaneContextMenu={canvasLocked ? undefined : handlePaneContextMenu} onPaneClick={() => { closeContextMenu(); clearCanvasSelection() }} onInit={(i) => { reactFlowRef.current = i }}
                    onNodesChange={overlayActions.handleNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onSelectionChange={onSelectionChange} onMoveStart={(e) => { if (e) closeContextMenu() }}
                    onMoveEnd={(_e, v) => updateDraft((c) => ({ ...c, viewport: v }), { recordHistory: false })} defaultViewport={draft.viewport}
                    onNodeContextMenu={(e, n) => { e.preventDefault(); e.stopPropagation(); if (canvasLocked) return; canvasRef.current?.focus(); openNodeContextMenu(n as FlowCanvasNode, e.clientX, e.clientY) }}
                    onEdgeContextMenu={(e, ed) => { e.preventDefault(); e.stopPropagation(); if (canvasLocked) return; canvasRef.current?.focus(); openEdgeContextMenu(ed.id, e.clientX, e.clientY) }}
                    minZoom={FLOW_CANVAS_MIN_ZOOM} fitView={!phone} fitViewOptions={FLOW_FIT_VIEW_OPTIONS} proOptions={{ hideAttribution: true }} className={cn("flows-canvas bg-transparent", spacePanActive && "flows-canvas-pan")}>
                    <Background variant={BackgroundVariant.Dots} gap={FLOW_CANVAS_BACKGROUND.gap} size={FLOW_CANVAS_BACKGROUND.dotSize} color={FLOW_CANVAS_BACKGROUND.dotColor} bgColor={FLOW_CANVAS_BACKGROUND.baseColor} />
                    {phone ? <PhoneCanvasChrome /> : <Panel position="bottom-left" className="flows-canvas-panel"><CanvasZoomPill resetZoom={1} testId="flow-canvas-zoom" /></Panel>}
                  </ReactFlow>
                  {replay.active ? (phone ? <ReplayPhoneView replay={replay} nodes={replayCanvas.nodes} triggerProvider={currentTriggerProvider} selectedNodeId={selectedNode?.id ?? null} onSelectNode={selectCanvasNode} {...replayRetry} />
                    : <ReplayBanner replay={replay} {...replayRetry} />) : null}
                  {!phone && contextMenu && contextMenuPosition && <CanvasContextMenu contextMenu={contextMenu} contextMenuRef={contextMenuRef} contextMenuPosition={contextMenuPosition} hasCanvasSelection={hasCanvasSelection} canUndo={canUndo && !editsLocked} canRedo={canRedo && !editsLocked} shortcutPrefix={primaryModifierLabel}
                    saving={saving} dirty={dirty} draftNodes={draft?.nodes ?? []} runContextMenuAction={runContextMenuAction} addNode={addNode} insertNodeOnEdge={insertNodeOnEdge} appendNodeAfter={appendNodeAfter} tidyCanvasLayout={tidyCanvasLayout} straightenCanvasSelection={straightenCanvasSelection}
                    undoDraft={undoDraft} redoDraft={redoDraft} persistFlow={persistFlow} duplicateSelectedCanvasItems={duplicateSelectedCanvasItems} deleteSelectedCanvasItems={deleteSelectedCanvasItems} selectAllCanvasAgents={selectAllCanvasAgents}
                    clearCanvasSelection={clearCanvasSelection} duplicateContextMenuNode={duplicateContextMenuNode} deleteContextMenuNode={deleteContextMenuNode} />}
                  {phone ? null : composer}
                </div>
                {replay.active ? <ReplayDrawer replay={replay} flowRuns={flowRuns} selectedNodeId={selectedNode?.id ?? null} onSelectNode={selectCanvasNode} phone={phone} />
                  : <ExecutionBar flowRuns={flowRuns} latestFlowRun={latestFlowRun} latestFlowRunStatus={latestFlowRunStatus} onViewRuns={() => setActiveFlowTab("runs")} onSelectRun={replay.enterRun} />}
              </TabsContent>
              <TabsContent value="runs" className="flex-1 min-h-0 overflow-y-auto"><RunsTabContent flowRuns={flowRuns} selectedRunId={selectedRunId} onSelectRun={replay.enterRun} activeRunActions={activeRunActions} onRunAction={(j, a) => { void runFlowJobAction(j, a) }} /></TabsContent>
            </Tabs>
          )}
        </section>
        <FlowRunDetailsDialog open={replay.detailsOpen && Boolean(selectedRunId)} runDetail={selectedRunDetail} runSummary={selectedRunSummary} loading={selectedRunDetailLoading} error={selectedRunDetailError} activeRunActions={activeRunActions} reviewFindingIssueActionId={reviewFindingIssueActionId}
          onOpenChange={(o) => { if (!o) replay.setDetailsOpen(false) }} onRunAction={(j, a) => { void runFlowJobAction(j, a) }} onCreateReviewFindingIssue={(f) => { void createReviewFindingIssue(f) }} />
        {rightSheetOpen && !phone && <div className="flows-inspector-backdrop fixed inset-0 z-30 bg-overlay" onClick={() => { clearCanvasSelection(); setAutomationSheetOpen(false) }} />}
        <FlowInspectorPanel panelWidth={panelWidth} onPanelWidthChange={setPanelWidth} gridRef={paneGridRef} open={rightSheetOpen} animateOpen={rightSheetAnimateOpen}
          assistant={reviewPanel} selectedNodeProposed={overlayModel.selectedNodeProposed} onRemoveProposedNode={overlayActions.removeProposedNode}
          selectedFlow={selectedFlow} draft={draft} selectedNode={selectedNode} latestFlowRun={latestFlowRun} scrollRef={inspectorScrollRef} onCollapse={() => inspectorReveal.setCollapsed(true)} onClearSelection={() => { clearCanvasSelection(); if (!phone) setAutomationSheetOpen(true) }} sheet={phone} footer={phone ? composer : null}
          onDuplicateNode={duplicateContextMenuNode} onDeleteNode={deleteContextMenuNode} updateDraft={updateDraft} onFlowNameChange={handleFlowNameChange}
          readOnly={editsLocked} readOnlyNote={draftReadOnly ? undefined : "Read-only while a version is compared."} replayTabs={replayInspectorTabs(replay, { scope, selectedNodeId: selectedNode?.id ?? null, ...replayRetry })}
          triggerLabel={currentTriggerLabel} triggerProvider={currentTriggerProvider} onConfigureTrigger={configureTrigger} onOpenAssistant={() => { if (!editsLocked) toggleAssistantPanel() }}
          nodeInspector={<>
                    {selectedAgentNode && <AgentInspector node={selectedAgentNode} draft={draft} agents={agents ?? []} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} selectedAgentDefinition={selectedAgentDefinition} availableModelOptions={availableModelOptions} enabledModelIds={enabledModelIds} quickReplaceFlowModelId={quickReplaceFlowModelId} quickReplaceFlowModelName={quickReplaceFlowModelName} canQuickReplaceFlowModel={canQuickReplaceFlowModel} harnessesResponse={harnessesResponse} harnessesLoading={harnessesLoading} harnessesError={harnessesError} apiKeysSettingsHref={apiKeysSettingsHref} sandboxTestRepoId={sandboxTestRepoId} onSandboxTestRepoIdChange={setSandboxTestRepoId} sandboxTestRepos={sandboxTestRepos} sandboxTestResult={sandboxTestResult} sandboxTestError={sandboxTestError} sandboxTestRunning={sandboxTestRunning} onRunSandboxTest={runAutomationSandboxTest} onClearSandboxTest={() => { setSandboxTestResult(null); setSandboxTestError(null) }} selectedStartConfig={selectedStartConfig} errorRouted={selectedAgentErrorRouted} onStopOnError={() => updateDraft((c) => ({ ...c, edges: c.edges.filter((e) => !(e.source === selectedAgentNode.id && e.sourceHandle === FAILURE_HANDLE_ID)) }), { mergeKey: "agent-stop-on-error" })} onAddErrorHandler={(x, y) => openErrorHandlerMenu(selectedAgentNode.id, x, y)} />}
                    {selectedStartNode && selectedFlow && <StartInspector node={selectedStartNode} selectedFlow={selectedFlow} updateNodeData={inspectorUpdateNodeData} installations={installations || []} triggerInstallationIds={triggerInstallationIds} updateTriggerInstallations={updateTriggerInstallations} slackInstallations={slackInstallations} slackChannels={slackChannels} slackChannelsLoading={slackChannelsLoading} slackChannelsLoadingMore={slackChannelsLoadingMore} slackChannelsHaveMore={slackChannelsHaveMore} slackChannelPageCount={slackChannelPageCount} setSlackChannelPageCount={setSlackChannelPageCount} slackConnectionsHref={slackConnectionsHref} selectedSlackTeamId={selectedSlackTeamId} generatedWebhookSecret={generatedWebhookSecret} webhookSecretGenerating={webhookSecretGenerating} generateWebhookSecret={generateWebhookSecret} copyWebhookValue={copyWebhookValue} dirty={dirty} triggerTestRunning={triggerTestRunning} runTriggerTest={runTriggerTest} />}
                    {selectedActionNode && <ActionInspector node={selectedActionNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} slackInstallations={slackInstallations} slackChannels={slackChannels} slackChannelsLoading={slackChannelsLoading} slackChannelsLoadingMore={slackChannelsLoadingMore} slackChannelsHaveMore={slackChannelsHaveMore} onLoadMoreSlackChannels={() => void setSlackChannelPageCount(slackChannelPageCount + 1)} slackConnectionsHref={slackConnectionsHref} selectedSlackTeamId={selectedSlackTeamId} />}
                    {selectedConditionNode && <ConditionInspector node={selectedConditionNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}{selectedClassifyNode && <ClassifyInspector node={selectedClassifyNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedParallelNode && <ParallelInspector node={selectedParallelNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedJoinNode && <JoinInspector node={selectedJoinNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedDelayNode && <DelayInspector node={selectedDelayNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedAwaitEventNode && <AwaitEventInspector node={selectedAwaitEventNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedSetVariableNode && <SetVariableInspector node={selectedSetVariableNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedTransformNode && <TransformInspector node={selectedTransformNode} updateNodeData={inspectorUpdateNodeData} onDelete={inspectorDeleteNode} />}
                    {selectedEndNode && <EndInspector node={selectedEndNode} updateNodeData={inspectorUpdateNodeData} />}
          </>} />
      </div>
      <SaveTemplateDialog open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen} saveTemplateName={saveTemplateName} onNameChange={setSaveTemplateName} saveTemplateScope={saveTemplateScope} onScopeChange={setSaveTemplateScope} savingTemplate={savingTemplate} onSave={() => void saveSelectedFlowAsTemplate()} activeTeamId={activeTeamId} teamTemplatesCanWrite={teamTemplatesCanWrite} />
      <DeleteTemplateDialog templateDeleteTarget={templateDeleteTarget} onOpenChange={setTemplateDeleteTarget} deletingTemplate={deletingTemplate} onDelete={() => void deleteSavedTemplate()} />
    </div>
  )
}
