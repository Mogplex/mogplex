"use client"

import type { ReactNode, RefObject } from "react"
import { MoreHoriz, SidebarCollapse, Xmark } from "iconoir-react"
import { cn } from "@/lib/utils"
import type { FlowCanvasNode, FlowDraftSnapshot } from "@/lib/flows/editor"
import { flowAgentRoleLabel } from "@/lib/flows/graph"
import type { Flow, FlowAgentNodeRole, FlowRunRecord } from "@/lib/types"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FlowAutomationInspector } from "./inspector-automation"
import { InspectorRunSummary } from "./inspector-run-summary"
import { FlowPanelResizer } from "./panel-resizer"

const NODE_KICKERS: Record<string, string> = {
  start: "Trigger",
  agent: "Agent",
  action: "Action",
  condition: "If",
  classify: "Classify",
  parallel: "Parallel",
  join: "Join",
  delay: "Wait",
  await_event: "Await event",
  set_variable: "Set variable",
  transform: "Transform",
  end: "End",
}

const REPLAY_READ_ONLY_NOTE = "Read-only while a run is replayed."

/** "Agent · Review", "Trigger · Schedule": what kind of node this is. */
export function nodeKicker(node: FlowCanvasNode, triggerProvider: string) {
  const base = NODE_KICKERS[node.type ?? ""] ?? "Node"
  if (node.type === "start") return `${base} · ${triggerProvider}`
  if (node.type !== "agent") return base
  const role = (node.data.role as FlowAgentNodeRole | undefined) ?? "review"
  return `${base} · ${flowAgentRoleLabel(role)}`
}

export interface FlowInspectorPanelProps {
  panelWidth: number
  onPanelWidthChange: (width: number) => void
  gridRef: RefObject<HTMLDivElement | null>
  open: boolean
  animateOpen: boolean
  /** Rendered instead of the inspector: the review of a patch or version diff. */
  assistant: ReactNode | null
  selectedFlow: Flow | undefined
  draft: FlowDraftSnapshot | null
  selectedNode: FlowCanvasNode | null
  /** The selected node is a proposal: edits tune the patch, not the draft. */
  selectedNodeProposed?: boolean
  /** Deletes a proposed node from the patch. */
  onRemoveProposedNode?: (nodeId: string) => void
  /** The type-specific editor for the selected node. */
  nodeInspector: ReactNode
  latestFlowRun: FlowRunRecord | null
  scrollRef: RefObject<HTMLDivElement | null>
  onCollapse: () => void
  /** Clears the canvas selection, returning the panel to the automation. */
  onClearSelection: () => void
  onDuplicateNode: (nodeId: string) => void
  onDeleteNode: (nodeId: string) => void
  updateDraft: (
    updater: (current: FlowDraftSnapshot) => FlowDraftSnapshot,
    options?: { recordHistory?: boolean; mergeKey?: string | null }
  ) => void
  onFlowNameChange: (name: string) => void
  triggerLabel: string
  triggerProvider: string
  onConfigureTrigger: () => void
  onOpenAssistant: () => void
  /** While a run is replayed: its This run tab, one tab away from Config. */
  replayTabs?: InspectorReplayTabs | null
  /** A run is replayed or a version is compared: settings are shown, not edited. */
  readOnly?: boolean
  readOnlyNote?: string
  /**
   * Phone: the panel is a bottom sheet with a grab handle, its X closes the
   * sheet, and `footer` (the assistant composer) replaces the run summary.
   */
  sheet?: boolean
  footer?: ReactNode
}

export type InspectorReplayTabs = {
  active: "run" | "config"
  onChange: (tab: "run" | "config") => void
  content: ReactNode
}

function InspectorTabs({ tabs }: { tabs: InspectorReplayTabs }) {
  return (
    <div role="tablist" aria-label="Inspector view" className="flex shrink-0 gap-0.5 border-b border-border px-3">
      {(["config", "run"] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tabs.active === tab}
          data-testid={`flows-inspector-tab-${tab}`}
          onClick={() => tabs.onChange(tab)}
          className={cn(
            "-mb-px h-9 border-b-2 px-2.5 text-[12.5px] font-medium transition-colors",
            tabs.active === tab ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {tab === "config" ? "Config" : "This run"}
        </button>
      ))}
    </div>
  )
}

/**
 * The docked right panel. It always shows something: the selected node, or
 * the automation itself when nothing is selected. The latest run's outcome,
 * cost and output stay pinned to its foot.
 */
export function FlowInspectorPanel({ gridRef, scrollRef, ...props }: FlowInspectorPanelProps) {
  const { selectedFlow, draft, selectedNode } = props
  const editable = selectedNode && selectedNode.type !== "start" && selectedNode.type !== "end"
  const readOnlyNote = props.readOnlyNote ?? REPLAY_READ_ONLY_NOTE

  return (
    <aside
      data-testid="flows-right-sheet"
      data-state={props.animateOpen ? "open" : "closed"}
      aria-label="Inspector"
      className={cn("flows-inspector min-h-0 flex-col overflow-hidden border-l border-border bg-card", props.open && "flows-inspector-open")}
    >
      <FlowPanelResizer width={props.panelWidth} onWidthChange={props.onPanelWidthChange} gridRef={gridRef} />
      <span aria-hidden="true" className="flows-sheet-grab" />
      {props.assistant ? (
        props.footer ? (
          // Phone: the review keeps the pinned composer under it, where its Apply and Discard live.
          <div className="flows-panel-shell">
            <div className="flex min-h-0 flex-1 flex-col">{props.assistant}</div>
            <div className="flows-phone-composer">{props.footer}</div>
          </div>
        ) : (
          props.assistant
        )
      ) : !selectedFlow || !draft ? (
        <div data-testid="flows-inspector-empty" className="flows-panel-shell">
          <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Select or create an automation to see its settings.
          </div>
        </div>
      ) : (
        <div className="flows-panel-shell">
          <div data-testid="flows-inspector-header" className="flows-panel-header justify-between gap-3">
            <div className="min-w-0">
              <div data-testid="flows-inspector-kicker" className="font-mono text-[10.5px] leading-none font-medium tracking-[0.12em] text-muted-foreground uppercase">
                {selectedNode
                  ? `${props.selectedNodeProposed ? "Proposed · " : ""}${nodeKicker(selectedNode, props.triggerProvider)}`
                  : "Automation"}
              </div>
              <div data-testid="flows-inspector-title" className="mt-1 truncate text-sm leading-5 font-semibold text-foreground">
                {selectedNode ? String(selectedNode.data.label || NODE_KICKERS[selectedNode.type ?? ""] || "Node") : draft.name || selectedFlow.name}
              </div>
            </div>
            {selectedNode ? (
              <div className="flex shrink-0 items-center gap-1">
              {editable ? (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild disabled={props.readOnly}>
                    <button
                      type="button"
                      data-testid="flows-inspector-node-actions"
                      aria-label="Node actions"
                      title={props.readOnly ? readOnlyNote : undefined}
                      className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                    >
                      <MoreHoriz className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="flows-theme">
                    {props.selectedNodeProposed && props.onRemoveProposedNode ? (
                      <DropdownMenuItem variant="destructive" onSelect={() => props.onRemoveProposedNode?.(selectedNode.id)}>
                        Remove from patch
                      </DropdownMenuItem>
                    ) : (
                      <>
                        <DropdownMenuItem onSelect={() => props.onDuplicateNode(selectedNode.id)}>Duplicate</DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => props.onDeleteNode(selectedNode.id)}>
                          Delete node
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
                <button
                  type="button"
                  data-testid="flows-inspector-close"
                  onClick={props.onClearSelection}
                  aria-label={props.sheet ? "Close inspector" : "Back to automation"}
                  title={props.sheet ? "Close" : "Back to automation"}
                  className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Xmark className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={props.onCollapse}
                aria-label="Minimize inspector"
                title="Minimize inspector"
                className="flows-inspector-dock-toggle size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <SidebarCollapse className="size-3.5 rotate-180" />
              </button>
            )}
          </div>
          {props.replayTabs ? <InspectorTabs tabs={props.replayTabs} /> : null}
          <div key={selectedFlow.id} ref={scrollRef} data-testid="flows-inspector-scroll" className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            {props.replayTabs?.active === "run" ? (
              props.replayTabs.content
            ) : (
              <fieldset disabled={props.readOnly} className="m-0 min-w-0 border-0 p-0">
                {props.readOnly ? (
                  <p data-testid="flows-inspector-read-only" className="mb-3 text-xs text-muted-foreground">
                    {readOnlyNote}
                  </p>
                ) : null}
                {selectedNode ? (
                  <section key={selectedNode.id} data-testid="flows-inspector-node" className="space-y-4">
                    {props.nodeInspector}
                  </section>
                ) : (
                  <FlowAutomationInspector
                    draft={draft}
                    updateDraft={props.updateDraft}
                    onFlowNameChange={props.onFlowNameChange}
                    triggerLabel={props.triggerLabel}
                    triggerProvider={props.triggerProvider}
                    onConfigureTrigger={props.onConfigureTrigger}
                    onOpenAssistant={props.onOpenAssistant}
                  />
                )}
              </fieldset>
            )}
          </div>
          {props.footer ? <div className="flows-phone-composer">{props.footer}</div> : null}
          {props.replayTabs || props.sheet ? null : <InspectorRunSummary run={props.latestFlowRun} nodeId={selectedNode?.id ?? null} />}
        </div>
      )}
    </aside>
  )
}
