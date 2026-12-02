"use client"

import type { ReactNode, RefObject } from "react"
import { NavArrowDown, Play, Redo, Sparks, Undo } from "iconoir-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { automationLifecycle } from "@/lib/flows/automation-list"
import type { FlowSaveStatus } from "@/lib/flows/save-presentation"
import type { Flow } from "@/lib/types"
import {
  EditorProblemsChip,
  EditorRunEstimate,
  EditorSaveState,
  EditorVersionMenu,
} from "./editor-header-status"
import {
  EditorBreadcrumbSwitcher,
  type EditorSwitcherActions,
  type EditorSwitcherFlow,
} from "./editor-header-switcher"
import type { FlowTab } from "./types"

const QUIET_TOOL_CLASS =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
const REPLAY_EDIT_TITLE = "Leave the run replay to edit"

export interface EditorHeaderProps {
  headerRef: RefObject<HTMLDivElement | null>
  backHref: string
  newAutomationHref: string
  flows: EditorSwitcherFlow[]
  selectedFlow: Flow
  draftName: string
  onFlowNameChange: (name: string) => void
  onSelectFlow: (flowId: string) => void
  switcherActions: EditorSwitcherActions
  hasUnpublishedChanges: boolean
  /** Replaces the default versions list in the version menu. */
  versionMenu?: ReactNode
  saveStatus: FlowSaveStatus
  dirty: boolean
  saving: boolean
  saveStatusTitle: string
  saveStatusAnnouncement: string | null
  primaryModifierLabel: string
  onPersist: () => void
  estimate: { costUsd: number | null; durationMs: number | null }
  problems: string[]
  activeFlowTab: FlowTab
  onTabChange: (tab: FlowTab) => void
  runsCount: number
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  /** Items for the Layout menu. */
  layoutMenu: ReactNode
  /** A run is replayed: Layout, the assistant and Run test, which open or edit the draft, wait. */
  editingDisabled?: boolean
  /** Why editing waits, for the disabled controls' tooltip. */
  editingDisabledTitle?: string
  assistantOpen: boolean
  onToggleAssistant: () => void
  onRunTest: () => void
  publishing: boolean
  shouldPublishLatestDraft: boolean
  primaryActionLabel: string
  primaryActionClassName: string
  onPublish: () => void
  onToggleStatus: () => void
}

/**
 * The editor's single 48px header row: where you are, what state the draft is
 * in, which view is showing, and the actions that apply to the whole graph.
 */
export function EditorHeader({ headerRef, ...props }: EditorHeaderProps) {
  const { selectedFlow, activeFlowTab, primaryModifierLabel } = props
  const lifecycle = automationLifecycle(selectedFlow)
  const publishDisabled =
    props.publishing || props.saving || (selectedFlow.status === "active" && !props.shouldPublishLatestDraft)

  // One row at every width. As the pane narrows, items give way in a fixed
  // order so nothing overlaps: the ⌘I hint first (it reads the wider Ctrl+I
  // off macOS), then the run estimate, then the save-state word, then the
  // breadcrumb and button labels, then the version pill and Layout menu.
  // Breakpoints are measured against the row's content and checked by
  // flows-editor-header.spec.ts.
  return (
    <div
      ref={headerRef}
      data-testid="flow-editor-header"
      className="relative z-20 flex h-12 min-w-[560px] shrink-0 items-center gap-2 border-b border-border bg-card px-3 font-sans"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        <EditorBreadcrumbSwitcher
          backHref={props.backHref}
          flows={props.flows}
          selectedFlow={selectedFlow}
          name={props.draftName}
          onNameChange={props.onFlowNameChange}
          onSelectFlow={props.onSelectFlow}
          newAutomationHref={props.newAutomationHref}
          actions={props.switcherActions}
          nameLocked={props.editingDisabled}
          nameLockedTitle={props.editingDisabledTitle ?? REPLAY_EDIT_TITLE}
          triggerSetupLocked={props.editingDisabled}
        />
        <EditorVersionMenu
          versionNumber={selectedFlow.published_version?.version_number ?? null}
          lifecycle={lifecycle}
          hasUnpublishedChanges={props.hasUnpublishedChanges}
          content={props.versionMenu}
        />
        <EditorSaveState
          saveStatus={props.saveStatus}
          dirty={props.dirty}
          saving={props.saving}
          title={props.saveStatusTitle}
          announcement={props.saveStatusAnnouncement}
          primaryModifierLabel={primaryModifierLabel}
          onPersist={props.onPersist}
        />
        <EditorRunEstimate costUsd={props.estimate.costUsd} durationMs={props.estimate.durationMs} />
        <EditorProblemsChip problems={props.problems} />
      </div>

      <div
        role="tablist"
        aria-label="Editor view"
        data-testid="flow-view-tabs"
        className="inline-flex h-8 shrink-0 overflow-hidden rounded-md border border-border bg-secondary"
      >
        {(["editor", "runs"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeFlowTab === tab}
            data-testid={tab === "runs" ? "flows-runs-tab" : "flows-canvas-tab"}
            onClick={() => props.onTabChange(tab)}
            className={cn(
              "px-3 text-[13px] font-medium transition-colors",
              activeFlowTab === tab ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab === "editor" ? "Canvas" : "Runs"}
            {tab === "runs" && props.runsCount > 0 ? (
              <span className="ml-1.5 text-muted-foreground">{props.runsCount}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div data-testid="flow-header-actions" className="flex shrink-0 items-center justify-end gap-1">
        <button
          type="button"
          onClick={props.onUndo}
          disabled={!props.canUndo}
          title={`Undo (${primaryModifierLabel}Z)`}
          aria-label="Undo"
          className={cn(QUIET_TOOL_CLASS, "hidden w-8 justify-center px-0 @2xl/flows:inline-flex")}
        >
          <Undo className="size-4" />
        </button>
        <button
          type="button"
          onClick={props.onRedo}
          disabled={!props.canRedo}
          title={`Redo (${primaryModifierLabel}Shift+Z${primaryModifierLabel === "Ctrl+" ? " / Ctrl+Y" : ""})`}
          aria-label="Redo"
          className={cn(QUIET_TOOL_CLASS, "hidden w-8 justify-center px-0 @2xl/flows:inline-flex")}
        >
          <Redo className="size-4" />
        </button>
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border @2xl/flows:block" />
        <DropdownMenu>
          <DropdownMenuTrigger data-testid="flow-layout-menu" disabled={props.editingDisabled} title={props.editingDisabled ? (props.editingDisabledTitle ?? REPLAY_EDIT_TITLE) : undefined} className={cn(QUIET_TOOL_CLASS, "hidden @4xl/flows:inline-flex")}>
            Layout
            <NavArrowDown aria-hidden="true" className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {props.layoutMenu}
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          data-testid="flow-assistant-toggle"
          aria-pressed={props.assistantOpen}
          onClick={props.onToggleAssistant}
          disabled={props.editingDisabled}
          title={props.editingDisabled ? (props.editingDisabledTitle ?? REPLAY_EDIT_TITLE) : undefined}
          className={cn(QUIET_TOOL_CLASS, props.assistantOpen && "bg-accent text-foreground")}
        >
          <Sparks aria-hidden="true" className="size-4" />
          <span className="sr-only @6xl/flows:not-sr-only">Assistant</span>
          <Kbd className="hidden font-mono text-[10.5px] @min-[90rem]/flows:inline-flex">{primaryModifierLabel}I</Kbd>
        </button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="flow-run-test-button"
          onClick={props.onRunTest}
          disabled={props.editingDisabled}
          title={props.editingDisabled ? (props.editingDisabledTitle ?? REPLAY_EDIT_TITLE) : undefined}
          className="h-8 gap-1.5 text-[13px]"
        >
          <Play aria-hidden="true" className="size-3.5" />
          <span className="sr-only @6xl/flows:not-sr-only">Run test</span>
        </Button>
        <Button
          type="button"
          size="sm"
          data-testid="flow-publish-button"
          onClick={() => {
            if (selectedFlow.status === "active" || props.shouldPublishLatestDraft) props.onPublish()
            else props.onToggleStatus()
          }}
          disabled={publishDisabled}
          className={cn(props.primaryActionClassName, "text-[13px] shadow-none hover:shadow-none")}
        >
          {props.primaryActionLabel}
        </Button>
      </div>
    </div>
  )
}

export function EditorToolbarLegacyBanner({
  effectiveLegacyAgentNodes,
}: {
  effectiveLegacyAgentNodes: Array<{
    nodeId: string
    label: string
    modelId: string
    source: "override" | "missing"
  }>
}) {
  if (effectiveLegacyAgentNodes.length === 0) return null

  return (
    <div
      data-testid="flows-legacy-model-banner"
      className="border-b border-amber-400/25 bg-amber-400/[0.08] px-3 py-2 font-sans text-xs text-amber-800 dark:text-amber-100"
    >
      {effectiveLegacyAgentNodes.length} node{effectiveLegacyAgentNodes.length === 1 ? "" : "s"} use models that are not enabled for this account.
    </div>
  )
}
