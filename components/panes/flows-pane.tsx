"use client"
import "@xyflow/react/dist/style.css"
import { useEffect, useRef, type CSSProperties } from "react"
import { useParams } from "next/navigation"
import { useTheme } from "next-themes"
import useSWR from "swr"
import useSWRInfinite from "swr/infinite"
import { Background, BackgroundVariant, Controls, ReactFlow, type ColorMode, type ReactFlowInstance } from "@xyflow/react"
import { useAgents } from "@/hooks/use-agents"
import { useModels } from "@/hooks/use-models"
import { useRepos } from "@/hooks/use-repos"
import { cn } from "@/lib/utils"
import { getActiveTeamRequestHeaders, useActiveTeamId } from "@/components/active-scope-provider"
import { flowAgentRoleLabel } from "@/lib/flows/graph"
import { type FlowCanvasEdge, type FlowCanvasNode, type FlowDraftClipboard } from "@/lib/flows/editor"
import type { Flow, PersonalFlowTemplatePage } from "@/lib/types"
import { FlowRunDetailsDialog } from "./flow-run-details"
import { FlowAssistantPanel } from "@/components/flows/flow-assistant-panel"
import { useFlowAssistantPanel } from "@/hooks/use-flow-assistant-panel"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { CursorPointer, Settings, SidebarCollapse, SidebarExpand, Xmark } from "iconoir-react"
import {
  type AutomationHarnessesResponse,
  FLOW_FIT_VIEW_OPTIONS, FLOW_CANVAS_BACKGROUND, FLOW_CANVAS_VIGNETTE_BACKGROUND, FLOW_ACTION_OPTIONS, AUTOSAVE_DELAY_MS, PUBLISH_SUCCESS_STATE_MS,
  ResponsiveMiniMap, NODE_TYPES,
  CanvasContextMenu, SaveTemplateDialog, DeleteTemplateDialog, RunsTabContent, ExecutionBar,
  ConditionInspector, ClassifyInspector, ParallelInspector, JoinInspector, DelayInspector, EndInspector,
  EditorHeader, EditorToolbarLegacyBanner,
  SetVariableInspector, TransformInspector, AwaitEventInspector, ActionInspector, NodeLibrarySidebar, AgentInspector, StartInspector,
  FlowPanelResizer, useFlowToolbarHeight,
  useFlowSelectionState, useFlowCreateBrowseState, useFlowTemplateState, useFlowChromeState, useFlowSavePublishState, useFlowSandboxTestState, useFlowRunActionsState,
  useFlowSavePublishHandlers, useFlowCrudHandlers, useFlowTemplateHandlers, useFlowCanvasHandlers, useFlowDraftMutations, useFlowContextMenuHandlers, useFlowGraphOperations, useFlowRunHandlers, useFlowTestHandlers, useFlowKeyboardEffects,
  useFlowDerivedSelection, useFlowSlackChannels, useFlowDerivedStatus,
  useFlowDerivedOptions,
  useFlowDerivedRuns,
  useFlowDerivedCanvas,
} from "./flows-pane/index"
import { useFlowAutosave } from "./flows-pane/use-flow-autosave"
import { EditorLayoutMenuItems } from "./flows-pane/editor-layout-menu"
import { useAutomationEditorRoute, useEditorHeaderModel } from "./flows-pane/use-automation-editor-route"
import { buildAutomationsHref } from "@/lib/automations-route"

const NO_FLOWS: Flow[] = []

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || `API error: ${response.status}`)
  }
  return response.json()
}

/**
 * The automation editor. On the Automations route it edits the automation in
 * the URL (`flowId`); as a workspace pane it keeps its own selection.
 */
export function FlowsPane({ flowId }: { flowId?: string } = {}) {
  const { scope } = useParams<{ scope: string }>()
  const { resolvedTheme } = useTheme()
  const canvasColorMode: ColorMode = resolvedTheme === "dark" ? "dark" : "light"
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
  const assistantPanelOpen = useFlowAssistantPanel((s) => s.open)
  const toggleAssistantPanel = useFlowAssistantPanel((s) => s.toggleOpen)
  const setAssistantPanelOpen = useFlowAssistantPanel((s) => s.setOpen)
  const {
    sandboxTestRepoId, setSandboxTestRepoId, sandboxTestNodeId, setSandboxTestNodeId,
    sandboxTestResult, setSandboxTestResult, sandboxTestError, setSandboxTestError,
    sandboxTestRunning, setSandboxTestRunning, triggerTestRunning, setTriggerTestRunning,
    webhookSecretGeneratingRef, webhookSecretGenerating, setWebhookSecretGenerating,
    generatedWebhookSecretState, setGeneratedWebhookSecretState, generatedWebhookSecret,
  } = useFlowSandboxTestState({ selectedFlowId })

  // Derived value hooks
  const derivedSelection = useFlowDerivedSelection({
    draft, selectedFlow, agents, installations, slackInstallationsResponse, scope,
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
  const derivedCanvas = useFlowDerivedCanvas({
    draft, triggerAccountLabel: derivedSelection.triggerAccountLabel,
    selectedStartConfig: derivedSelection.selectedStartConfig, repos, contextMenu,
    openEdgeContextMenu: (edgeId, x, y) => setContextMenu({ kind: "edge", x, y, flowPosition: null, nodeId: null, nodeType: null, edgeId }),
  })

  const { selectedNode, selectedStartConfig, selectedAgentNode, selectedStartNode, selectedActionNode,
    selectedConditionNode, selectedClassifyNode, selectedParallelNode, selectedJoinNode, selectedDelayNode,
    selectedAwaitEventNode, selectedSetVariableNode, selectedTransformNode, selectedEndNode,
    selectedAgentDefinition, triggerInstallationIds, slackInstallations,
    slackConnectionsHref, apiKeysSettingsHref, selectedSlackTeamId } = derivedSelection
  const { primaryModifierLabel, saveStatusTitle, saveStatusAnnouncement, hasUnpublishedGraphChanges,
    shouldPublishLatestDraft, primaryActionLabel, primaryActionClassName } = derivedStatus
  const { availableModelOptions, enabledModelIds, quickReplaceFlowModelId, quickReplaceFlowModelName,
    canQuickReplaceFlowModel, effectiveLegacyAgentNodes } = derivedOptions
  const { flowRuns, latestFlowRun, latestFlowRunStatus, selectedRunSummary } = derivedRuns
  const { renderedCanvasNodes, currentTriggerNode,
    sandboxTestRepos, hasCanvasSelection, contextMenuPosition, edgeTypes, renderedEdges, draftGraph } = derivedCanvas

  const inspectorOpen = Boolean(selectedFlow && selectedNode)
  const rightSheetOpen = assistantPanelOpen || inspectorOpen
  const inspectorDockCollapsed = inspectorCollapsed && !rightSheetOpen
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
  const { updateDraft, handleFlowNameChange, onNodesChange, onEdgesChange, onConnect, onSelectionChange,
    updateNodeData, updateTriggerInstallations } = useFlowCanvasHandlers({
    setHistory, historyMergeRef, selectedFlow, reactFlowRef, fittedFlowIdRef, hydratedFlowIdRef,
    installations, selectedStartNode,
  })
  const { getDefaultInsertionPosition, addNode, selectCanvasNode, applyTriggerPreset, deleteSelectedNode,
    deleteSelectedCanvasItems, duplicateSelectedCanvasItems, duplicateContextMenuNode, deleteContextMenuNode,
    copySelectedCanvasItems, cutSelectedCanvasItems, pasteCanvasItems, clearCanvasSelection, selectAllCanvasAgents } = useFlowDraftMutations({
    draft, updateDraft, updateNodeData, agents, selectedStartConfigEvent: selectedStartConfig?.event,
    currentTriggerNode, selectedNode, reactFlowRef, canvasClipboardRef, canvasPasteCountRef,
  })
  const { closeContextMenu, resolveContextMenuPoint, openCanvasContextMenu, openNodeContextMenu,
    openEdgeContextMenu, handlePaneContextMenu, runContextMenuAction } = useFlowContextMenuHandlers({
    setContextMenu, updateDraft, editorRef, canvasRef, reactFlowRef,
  })
  const { insertNodeOnEdge, tidyCanvasLayout, straightenCanvasSelection, applyAssistantGraph } = useFlowGraphOperations({
    draft, updateDraft, agents, selectedStartConfigEvent: selectedStartConfig?.event,
  })
  const { runFlowJobAction, createReviewFindingIssue } = useFlowRunHandlers({
    activeRunActionsRef, setActiveRunActions, reviewFindingIssueActionId, setReviewFindingIssueActionId,
    selectedRunDetail, mutateFlowRuns, mutateFlows, mutateSelectedRunDetail,
  })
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

  useEffect(() => {
    if (!rightSheetAnimateOpen || !selectedFlowId) return
    const flowId = selectedFlowId
    let fitRaf: number | null = null
    const layoutRaf = requestAnimationFrame(() => {
      fitRaf = requestAnimationFrame(() => {
        if (hydratedFlowIdRef.current === flowId) void reactFlowRef.current?.fitView(FLOW_FIT_VIEW_OPTIONS)
      })
    })
    return () => { cancelAnimationFrame(layoutRaf); if (fitRaf !== null) cancelAnimationFrame(fitRaf) }
  }, [rightSheetAnimateOpen, selectedFlowId])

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
    selectedFlow, selectedRunId, activeFlowTab, contextMenu, closeContextMenu, contextMenuRef, canvasRef,
    persistFlow, undoDraft, redoDraft, duplicateSelectedCanvasItems, copySelectedCanvasItems, cutSelectedCanvasItems,
    pasteCanvasItems, selectAllCanvasAgents, clearCanvasSelection, deleteSelectedCanvasItems,
  })

  const { problems, estimate } = useEditorHeaderModel({ draftGraph, flowRuns })
  const automationsHref = scope ? buildAutomationsHref(scope) : "/"
  const routeFlowMissing = Boolean(flowId && flows && !flows.some((flow) => flow.id === flowId))
  const configureTrigger = () => { if (currentTriggerNode) selectCanvasNode(currentTriggerNode.id) }

  return (
    <div className="flows-pane relative flex h-full min-h-0 flex-col bg-background">
      {selectedFlow && draft ? (
        <>
          <EditorHeader headerRef={editorToolbarRef} backHref={automationsHref} newAutomationHref={automationsHref} flows={visibleFlows} selectedFlow={selectedFlow}
            draftName={draft.name} onFlowNameChange={handleFlowNameChange} onSelectFlow={setSelectedFlowId} hasUnpublishedChanges={dirty || hasUnpublishedGraphChanges}
            switcherActions={{ onConfigureTrigger: configureTrigger, onDuplicate: () => void duplicateSelectedFlow(), onDelete: () => void deleteSelectedFlow(),
              onSaveAsTemplate: () => { setSaveTemplateName(selectedFlow.name); setSaveTemplateScope(activeTeamId && teamTemplatesCanWrite ? "team" : "personal"); setTemplatePickerOpen(false); setSaveTemplateOpen(true) } }}
            saveStatus={saveStatus} dirty={dirty} saving={saving} saveStatusTitle={saveStatusTitle} saveStatusAnnouncement={saveStatusAnnouncement} primaryModifierLabel={primaryModifierLabel}
            onPersist={() => void persistFlow({ reason: "manual" })} estimate={estimate} problems={problems} activeFlowTab={activeFlowTab} onTabChange={setActiveFlowTab} runsCount={flowRuns.length}
            canUndo={canUndo} canRedo={canRedo} onUndo={undoDraft} onRedo={redoDraft} layoutMenu={<EditorLayoutMenuItems onTidy={() => tidyCanvasLayout()} onStraighten={() => straightenCanvasSelection()} />}
            assistantOpen={assistantPanelOpen} onToggleAssistant={() => toggleAssistantPanel()} onRunTest={configureTrigger} publishing={publishing} shouldPublishLatestDraft={shouldPublishLatestDraft}
            primaryActionLabel={primaryActionLabel} primaryActionClassName={primaryActionClassName} onPublish={() => void publishFlow()} onToggleStatus={() => void toggleFlowStatus()} />
          <EditorToolbarLegacyBanner effectiveLegacyAgentNodes={effectiveLegacyAgentNodes} />
        </>
      ) : null}
      {inspectorDockCollapsed && <button type="button" onClick={() => setInspectorCollapsed(false)} aria-label="Expand inspector" title="Expand inspector" className="flows-inspector-dock-toggle absolute right-3 top-[60px] z-30 size-8 place-items-center rounded-md border border-border bg-card/95 text-muted-foreground shadow-sm transition-colors hover:border-foreground/25 hover:text-foreground"><SidebarExpand className="size-4 rotate-180" /></button>}
      <div ref={paneGridRef} style={{ "--flows-panel-width": `${panelWidth}px` } as CSSProperties}
        className={cn("flows-pane-grid grid min-h-0 flex-1", inspectorOpen && "flows-pane-grid-inspector-open", assistantPanelOpen && "flows-pane-grid-assistant-open", sidebarCollapsed && "flows-pane-grid-sidebar-collapsed", inspectorDockCollapsed && "flows-pane-grid-inspector-collapsed")}>
        <NodeLibrarySidebar sidebarCollapsed={sidebarCollapsed} onCollapse={setSidebarCollapsed} hasTrigger={Boolean(currentTriggerNode)} onApplyTriggerPreset={applyTriggerPreset} onAddNode={addNode} />
        <section ref={editorRef} tabIndex={0} onMouseDownCapture={() => editorRef.current?.focus()} className="flows-editor-column min-w-0 min-h-0 flex flex-col bg-transparent outline-none">
          {!selectedFlow || !draft ? <div data-testid="flow-editor-placeholder" className="flex h-full flex-col items-center justify-center gap-2 font-sans text-sm text-muted-foreground">{routeFlowMissing ? <><span>This automation does not exist or you no longer have access to it.</span><a href={automationsHref} className="text-foreground underline underline-offset-4">Back to Automations</a></> : flowId || isLoading ? "Loading automation…" : "Select or create a flow to begin."}</div> : (
            <Tabs value={activeFlowTab} onValueChange={setActiveFlowTab} className="relative flex min-h-0 flex-1 flex-col gap-0">
              <TabsContent value="editor" forceMount className="flex-1 min-h-0 relative data-[state=inactive]:hidden">
                <div ref={canvasRef} tabIndex={-1} onMouseDownCapture={() => canvasRef.current?.focus()} className="relative h-full outline-none">
                  <ReactFlow nodes={renderedCanvasNodes} edges={renderedEdges} nodeTypes={NODE_TYPES} edgeTypes={edgeTypes} colorMode={canvasColorMode} panOnDrag={spacePanActive ? [0, 1] : false} selectionOnDrag={!spacePanActive}
                    panActivationKeyCode={null} deleteKeyCode={null} onPaneContextMenu={handlePaneContextMenu} onPaneClick={() => { closeContextMenu(); clearCanvasSelection() }} onInit={(i) => { reactFlowRef.current = i }}
                    onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onSelectionChange={onSelectionChange} onMoveStart={(e) => { if (e) closeContextMenu() }}
                    onMoveEnd={(_e, v) => updateDraft((c) => ({ ...c, viewport: v }), { recordHistory: false })} defaultViewport={draft.viewport}
                    onNodeContextMenu={(e, n) => { e.preventDefault(); e.stopPropagation(); canvasRef.current?.focus(); openNodeContextMenu(n as FlowCanvasNode, e.clientX, e.clientY) }}
                    onEdgeContextMenu={(e, ed) => { e.preventDefault(); e.stopPropagation(); canvasRef.current?.focus(); openEdgeContextMenu(ed.id, e.clientX, e.clientY) }}
                    minZoom={0.1} fitView fitViewOptions={FLOW_FIT_VIEW_OPTIONS} proOptions={{ hideAttribution: true }} className={cn("flows-canvas bg-transparent", spacePanActive && "flows-canvas-pan")}>
                    <Background variant={BackgroundVariant.Dots} gap={FLOW_CANVAS_BACKGROUND.gap} size={FLOW_CANVAS_BACKGROUND.dotSize} color={FLOW_CANVAS_BACKGROUND.dotColor} bgColor={FLOW_CANVAS_BACKGROUND.baseColor} />
                    <div aria-hidden="true" data-testid="flow-canvas-vignette" className="pointer-events-none absolute inset-0 z-[1]" style={{ background: FLOW_CANVAS_VIGNETTE_BACKGROUND }} />
                    <ResponsiveMiniMap /><Controls />
                  </ReactFlow>
                  <ExecutionBar latestFlowRun={latestFlowRun} latestFlowRunStatus={latestFlowRunStatus} onViewRuns={() => setActiveFlowTab("runs")} />
                  {contextMenu && contextMenuPosition && <CanvasContextMenu contextMenu={contextMenu} contextMenuRef={contextMenuRef} contextMenuPosition={contextMenuPosition} hasCanvasSelection={hasCanvasSelection} canUndo={canUndo} canRedo={canRedo}
                    saving={saving} dirty={dirty} draftNodes={draft?.nodes ?? []} runContextMenuAction={runContextMenuAction} addNode={addNode} insertNodeOnEdge={insertNodeOnEdge} tidyCanvasLayout={tidyCanvasLayout} straightenCanvasSelection={straightenCanvasSelection}
                    undoDraft={undoDraft} redoDraft={redoDraft} persistFlow={persistFlow} duplicateSelectedCanvasItems={duplicateSelectedCanvasItems} deleteSelectedCanvasItems={deleteSelectedCanvasItems} selectAllCanvasAgents={selectAllCanvasAgents}
                    clearCanvasSelection={clearCanvasSelection} duplicateContextMenuNode={duplicateContextMenuNode} deleteContextMenuNode={deleteContextMenuNode} />}
                </div>
              </TabsContent>
              <TabsContent value="runs" className="flex-1 min-h-0 overflow-y-auto"><RunsTabContent flowRuns={flowRuns} selectedRunId={selectedRunId} onSelectRun={setSelectedRunId} activeRunActions={activeRunActions} onRunAction={(j, a) => { void runFlowJobAction(j, a) }} /></TabsContent>
            </Tabs>
          )}
        </section>
        <FlowRunDetailsDialog open={Boolean(selectedRunId)} runDetail={selectedRunDetail} runSummary={selectedRunSummary} loading={selectedRunDetailLoading} error={selectedRunDetailError} activeRunActions={activeRunActions} reviewFindingIssueActionId={reviewFindingIssueActionId}
          onOpenChange={(o) => { if (!o) setSelectedRunId(null) }} onRunAction={(j, a) => { void runFlowJobAction(j, a) }} onCreateReviewFindingIssue={(f) => { void createReviewFindingIssue(f) }} />
        {rightSheetOpen && <div className="flows-inspector-backdrop fixed inset-0 z-30 bg-overlay" onClick={() => { if (assistantPanelOpen) setAssistantPanelOpen(false); else clearCanvasSelection() }} />}
        <aside data-testid="flows-right-sheet" data-state={rightSheetAnimateOpen ? "open" : "closed"} className={cn("flows-inspector min-h-0 flex-col overflow-hidden border-l border-border bg-card", rightSheetOpen && "flows-inspector-open")}>
          <FlowPanelResizer width={panelWidth} onWidthChange={setPanelWidth} gridRef={paneGridRef} />
          {assistantPanelOpen && selectedFlow && draftGraph ? <FlowAssistantPanel key={selectedFlow.id} flowId={selectedFlow.id} graph={draftGraph} onApplyGraph={applyAssistantGraph} /> : !selectedFlow || !selectedNode ? (
            <div data-testid="flows-inspector-empty" className="flows-panel-shell">
              <div className="flows-panel-header"><span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-input text-muted-foreground"><Settings className="size-4" /></span><div className="min-w-0"><div className="text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">Inspector</div><div className="mt-0.5 truncate text-[10px] text-muted-foreground">Workflow configuration</div></div><button type="button" onClick={() => setInspectorCollapsed(true)} aria-label="Minimize inspector" title="Minimize inspector" className="flows-inspector-dock-toggle ml-auto size-7 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"><SidebarCollapse className="size-3.5 rotate-180" /></button></div>
              <div data-testid="flows-inspector-empty-body" className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 py-10 text-center">
                <div className="grid size-12 place-items-center rounded-full border border-dashed border-border bg-muted text-muted-foreground"><CursorPointer className="size-5" /></div><div className="mt-4 text-sm font-medium text-foreground">Select a node</div>
                <p className="mt-1.5 max-w-[220px] text-[11px] leading-5 text-muted-foreground">Choose a canvas node or its library trigger to edit configuration, inputs, and runtime behavior.</p>
                {selectedFlow && draft ? <div className="mt-6 grid w-full grid-cols-2 gap-2"><div className="rounded-lg border border-border bg-muted px-3 py-2.5 text-left"><div className="text-[9px] tracking-[0.16em] text-muted-foreground uppercase">Nodes</div><div className="mt-1 text-sm font-semibold text-foreground">{draft.nodes.length}</div></div><div className="rounded-lg border border-border bg-muted px-3 py-2.5 text-left"><div className="text-[9px] tracking-[0.16em] text-muted-foreground uppercase">Connections</div><div className="mt-1 text-sm font-semibold text-foreground">{draft.edges.length}</div></div></div> : null}
              </div>
            </div>
          ) : (
            <div className="flows-panel-shell">
              <div data-testid="flows-inspector-header" className="flows-panel-header justify-between">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-accent-violet/20 bg-accent-violet/[0.08] text-accent-violet"><Settings className="size-4" /></span>
                <div className="min-w-0 flex-1"><div className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{selectedNode.type} · {selectedNode.id}</div><div className="mt-0.5 truncate text-xs font-semibold text-foreground">{selectedNode.type === "agent" ? flowAgentRoleLabel(selectedAgentNode?.data.role || "review") : selectedNode.type === "action" ? FLOW_ACTION_OPTIONS.find((o) => o.value === selectedActionNode?.data.operation)?.label ?? "Action" : selectedNode.type === "condition" ? "If branch" : selectedNode.type === "classify" ? "Classify operator" : selectedNode.type === "parallel" ? "Parallel operator" : selectedNode.type === "join" ? "Merge operator" : selectedNode.type === "delay" ? "Wait operator" : selectedNode.type === "await_event" ? "Await event operator" : selectedNode.type === "set_variable" ? "Set variable operator" : selectedNode.type === "transform" ? "Transform operator" : selectedNode.type === "start" ? "Entry point" : "Exit point"}</div></div>
                <button type="button" data-testid="flows-inspector-close" onClick={() => clearCanvasSelection()} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground" aria-label="Close node sheet" title="Close"><Xmark className="size-4" /></button>
              </div>
              <div key={selectedFlow.id} ref={inspectorScrollRef} data-testid="flows-inspector-scroll" className="@container min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5">
                <section key={selectedNode.id} className="space-y-3">
                  {selectedNode ? <div className="space-y-4 rounded-lg border border-border/80 bg-background/60 p-4 shadow-sm">
                    {selectedAgentNode && <AgentInspector node={selectedAgentNode} draft={draft} agents={agents ?? []} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} selectedAgentDefinition={selectedAgentDefinition} availableModelOptions={availableModelOptions} enabledModelIds={enabledModelIds} quickReplaceFlowModelId={quickReplaceFlowModelId} quickReplaceFlowModelName={quickReplaceFlowModelName} canQuickReplaceFlowModel={canQuickReplaceFlowModel} harnessesResponse={harnessesResponse} harnessesLoading={harnessesLoading} harnessesError={harnessesError} apiKeysSettingsHref={apiKeysSettingsHref} sandboxTestRepoId={sandboxTestRepoId} onSandboxTestRepoIdChange={setSandboxTestRepoId} sandboxTestRepos={sandboxTestRepos} sandboxTestResult={sandboxTestResult} sandboxTestError={sandboxTestError} sandboxTestRunning={sandboxTestRunning} onRunSandboxTest={runAutomationSandboxTest} onClearSandboxTest={() => { setSandboxTestResult(null); setSandboxTestError(null) }} selectedStartConfig={selectedStartConfig} />}
                    {selectedStartNode && selectedFlow && <StartInspector node={selectedStartNode} selectedFlow={selectedFlow} updateNodeData={updateNodeData} installations={installations || []} triggerInstallationIds={triggerInstallationIds} updateTriggerInstallations={updateTriggerInstallations} slackInstallations={slackInstallations} slackChannels={slackChannels} slackChannelsLoading={slackChannelsLoading} slackChannelsLoadingMore={slackChannelsLoadingMore} slackChannelsHaveMore={slackChannelsHaveMore} slackChannelPageCount={slackChannelPageCount} setSlackChannelPageCount={setSlackChannelPageCount} slackConnectionsHref={slackConnectionsHref} selectedSlackTeamId={selectedSlackTeamId} generatedWebhookSecret={generatedWebhookSecret} webhookSecretGenerating={webhookSecretGenerating} generateWebhookSecret={generateWebhookSecret} copyWebhookValue={copyWebhookValue} dirty={dirty} triggerTestRunning={triggerTestRunning} runTriggerTest={runTriggerTest} />}
                    {selectedActionNode && <ActionInspector node={selectedActionNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} slackInstallations={slackInstallations} slackChannels={slackChannels} slackChannelsLoading={slackChannelsLoading} slackChannelsLoadingMore={slackChannelsLoadingMore} slackChannelsHaveMore={slackChannelsHaveMore} onLoadMoreSlackChannels={() => void setSlackChannelPageCount(slackChannelPageCount + 1)} slackConnectionsHref={slackConnectionsHref} selectedSlackTeamId={selectedSlackTeamId} />}
                    {selectedConditionNode && <ConditionInspector node={selectedConditionNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}{selectedClassifyNode && <ClassifyInspector node={selectedClassifyNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedParallelNode && <ParallelInspector node={selectedParallelNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedJoinNode && <JoinInspector node={selectedJoinNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedDelayNode && <DelayInspector node={selectedDelayNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedAwaitEventNode && <AwaitEventInspector node={selectedAwaitEventNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedSetVariableNode && <SetVariableInspector node={selectedSetVariableNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedTransformNode && <TransformInspector node={selectedTransformNode} updateNodeData={updateNodeData} onDelete={deleteSelectedNode} />}
                    {selectedEndNode && <EndInspector node={selectedEndNode} updateNodeData={updateNodeData} />}
                  </div> : <div className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">Select a node to edit its properties. Agent overrides only change this flow node, never the master agent.</div>}
                </section>
                <div className="space-y-5 border-t border-border pt-5"><div className="ui-kicker">Flow</div><section className="space-y-2"><label htmlFor="flow-description" className="ui-section-title">Description</label><Textarea id="flow-description" value={draft?.description ?? ""} onChange={(e) => updateDraft((c) => ({ ...c, description: e.target.value }), { mergeKey: "flow-description" })} rows={3} placeholder="Describe what this flow should accomplish." className="bg-input/40" /></section><section className="space-y-2"><div className="ui-section-title">Notes</div><Textarea value={draft?.notes ?? ""} onChange={(e) => updateDraft((c) => ({ ...c, notes: e.target.value }), { mergeKey: "flow-notes" })} rows={8} placeholder="Capture intent, guardrails, and context for this flow." /></section><section><Button type="button" variant="outline" size="sm" onClick={() => toggleAssistantPanel()} className="w-full">Open assistant</Button></section></div>
              </div>
            </div>
          )}
        </aside>
      </div>
      <SaveTemplateDialog open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen} saveTemplateName={saveTemplateName} onNameChange={setSaveTemplateName} saveTemplateScope={saveTemplateScope} onScopeChange={setSaveTemplateScope} savingTemplate={savingTemplate} onSave={() => void saveSelectedFlowAsTemplate()} activeTeamId={activeTeamId} teamTemplatesCanWrite={teamTemplatesCanWrite} />
      <DeleteTemplateDialog templateDeleteTarget={templateDeleteTarget} onOpenChange={setTemplateDeleteTarget} deletingTemplate={deletingTemplate} onDelete={() => void deleteSavedTemplate()} />
    </div>
  )
}
