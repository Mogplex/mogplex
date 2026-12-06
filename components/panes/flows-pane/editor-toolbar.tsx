"use client"

import type { ReactNode, RefObject } from "react"
import { NavArrowDown } from "iconoir-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { automationLifecycle } from "@/lib/flows/automation-list"
import type { FlowSaveStatus } from "@/lib/flows/save-presentation"
import type { Flow } from "@/lib/types"
import {
  EditorProblemsChip,
  EditorSaveState,
  EditorVersionMenu,
  formatRunEstimate,
} from "./editor-header-status"
import {
  EditorBreadcrumbSwitcher,
  type EditorSwitcherActions,
  type EditorSwitcherFlow,
} from "./editor-header-switcher"
import { publishBlocked, runPrimaryAction } from "./phone-editor-header"
import type { FlowTab } from "./types"
import "./editor-header.css"

const REPLAY_EDIT_TITLE = "Leave the run replay to edit"

/** The board's layers glyph for Layout. */
function LayersIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3" />
    </svg>
  )
}

/** The board's play-in-a-circle glyph for Run test. */
function RunIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
      <circle cx="8" cy="8" r="5.75" />
      <path d="M6.75 5.75l3.25 2.25-3.25 2.25z" />
    </svg>
  )
}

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
  /** The latest run's status, for the icon before the name. */
  lastRunStatus?: string | null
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
  onPublish: () => void
  onToggleStatus: () => void
}

/**
 * The editor's single 44px header row: where you are, what state the draft is
 * in, which view is showing, and the actions that apply to the whole graph.
 * Undo and redo live on their shortcuts and in the canvas menu; the run
 * estimate is in the Run test tooltip.
 */
export function EditorHeader({ headerRef, ...props }: EditorHeaderProps) {
  const { selectedFlow, activeFlowTab, primaryModifierLabel } = props
  const lifecycle = automationLifecycle(selectedFlow)
  // A replay shows a past run; the draft waits, and so does publishing it.
  const publishDisabled = publishBlocked(props) || Boolean(props.editingDisabled)
  const estimate = formatRunEstimate(props.estimate)
  const editTitle = props.editingDisabled ? (props.editingDisabledTitle ?? REPLAY_EDIT_TITLE) : undefined

  // One row at every width. As the pane narrows, items give way in a fixed
  // order so nothing overlaps: the ⌘I hint first (it reads the wider Ctrl+I
  // off macOS), then the save-state word, then the breadcrumb and button
  // labels, then the version pill and Layout menu.
  // Breakpoints are measured against the row's content and checked by
  // flows-editor-header.spec.ts.
  return (
    <div
      ref={headerRef}
      data-testid="flow-editor-header"
      className="relative z-20 flex h-11 min-w-[560px] shrink-0 items-center gap-2 border-b border-[var(--line)] bg-[var(--app-main)] pr-2 pl-1.5 font-sans"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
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
          lastRunStatus={props.lastRunStatus}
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
        <EditorProblemsChip problems={props.problems} />
      </div>

      <div role="tablist" aria-label="Editor view" data-testid="flow-view-tabs" className="app-segmented flows-view-tabs shrink-0">
        {(["editor", "runs"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeFlowTab === tab}
            data-testid={tab === "runs" ? "flows-runs-tab" : "flows-canvas-tab"}
            onClick={() => props.onTabChange(tab)}
            className="app-seg"
          >
            {tab === "editor" ? "Canvas" : "Runs"}
            {tab === "runs" && props.runsCount > 0 ? <span className="flows-view-count">{props.runsCount}</span> : null}
          </button>
        ))}
      </div>

      <div data-testid="flow-header-actions" className="flex shrink-0 items-center justify-end gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger data-testid="flow-layout-menu" disabled={props.editingDisabled} title={editTitle} className="flows-head-control hidden @4xl/flows:inline-flex">
            <LayersIcon />
            Layout
            <NavArrowDown aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {props.layoutMenu}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="flow-assistant-toggle"
          aria-pressed={props.assistantOpen}
          onClick={props.onToggleAssistant}
          disabled={props.editingDisabled}
          title={editTitle}
          className={cn("text-[var(--text-3)]", props.assistantOpen && "bg-[var(--wash)] text-[var(--text-1)]")}
        >
          Assistant
          <kbd className="flows-head-kbd hidden @min-[90rem]/flows:inline">{primaryModifierLabel}I</kbd>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          data-testid="flow-run-test-button"
          onClick={props.onRunTest}
          disabled={props.editingDisabled}
          title={editTitle ?? (estimate ? `Run test · ${estimate}` : "Run test")}
        >
          <RunIcon />
          <span className="sr-only @6xl/flows:not-sr-only">Run test</span>
        </Button>
        <Button
          type="button"
          size="sm"
          data-testid="flow-publish-button"
          onClick={() => runPrimaryAction(props)}
          disabled={publishDisabled}
          className="disabled:opacity-40"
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
