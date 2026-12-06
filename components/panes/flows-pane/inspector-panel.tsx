"use client"

import type { ReactNode, RefObject } from "react"
import { MoreHoriz, SidebarCollapse, Xmark } from "iconoir-react"
import { cn } from "@/lib/utils"
import type { FlowCanvasNode, FlowDraftSnapshot } from "@/lib/flows/editor"
import { flowAgentRoleLabel } from "@/lib/flows/graph"
import type { Flow, FlowAgentNodeRole } from "@/lib/types"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FlowAutomationInspector } from "./inspector-automation"
import { FlowPanelResizer } from "./panel-resizer"
import "./inspector.css"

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

const HEAD_ICON_BUTTON_CLASS =
  "grid size-7 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"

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
    <div role="tablist" aria-label="Inspector view" className="flex shrink-0 gap-0.5 px-4 pb-2.5">
      {(["config", "run"] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tabs.active === tab}
          data-testid={`flows-inspector-tab-${tab}`}
          onClick={() => tabs.onChange(tab)}
          className="app-tab"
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

  const body = props.assistant ? (
    props.assistant
  ) : !selectedFlow || !draft ? (
    <div data-testid="flows-inspector-empty" className="flows-panel-shell">
      <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
        Select or create an automation to see its settings.
      </div>
    </div>
  ) : (
    <div className="flows-panel-shell">
      <div data-testid="flows-inspector-header" className="flex flex-none items-start gap-0.5 bg-[var(--app-main)] pt-3 pr-2 pb-2 pl-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <div data-testid="flows-inspector-kicker" className="truncate text-xs text-[var(--text-3)]">
            {selectedNode
              ? `${props.selectedNodeProposed ? "Proposed · " : ""}${nodeKicker(selectedNode, props.triggerProvider)}`
              : "Automation"}
          </div>
          <div data-testid="flows-inspector-title" className="app-page-title truncate">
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
                  className={HEAD_ICON_BUTTON_CLASS}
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
              className={HEAD_ICON_BUTTON_CLASS}
            >
              <Xmark className="size-4" />
            </button>
          </div>
        ) : props.sheet ? (
          // The automation sheet (opened by the Assistant or ⌘I) closes
          // like a node's. On a phone onCollapse only closes the sheet and
          // leaves the docked inspector's saved preference alone.
          <button
            type="button"
            data-testid="flows-inspector-close"
            onClick={props.onCollapse}
            aria-label="Close inspector"
            title="Close"
            className={HEAD_ICON_BUTTON_CLASS}
          >
            <Xmark className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={props.onCollapse}
            aria-label="Minimize inspector"
            title="Minimize inspector"
            className="flows-inspector-dock-toggle size-7 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)]"
          >
            <SidebarCollapse className="size-3.5 rotate-180" />
          </button>
        )}
      </div>
      {props.replayTabs ? <InspectorTabs tabs={props.replayTabs} /> : null}
      <div key={selectedFlow.id} ref={scrollRef} data-testid="flows-inspector-scroll" className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4">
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
              <section key={selectedNode.id} data-testid="flows-inspector-node" className="flex flex-col gap-[14px]">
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
              />
            )}
          </fieldset>
        )}
      </div>
    </div>
  )


  return (
    <aside
      data-testid="flows-right-sheet"
      data-state={props.animateOpen ? "open" : "closed"}
      // A closed sheet is off screen: keep its controls out of the tab order.
      inert={props.sheet && !props.animateOpen ? true : undefined}
      aria-label="Inspector"
      className={cn("flows-inspector min-h-0 flex-col overflow-hidden border-l border-[var(--line)] bg-[var(--app-main)]", props.open && "flows-inspector-open")}
    >
      <FlowPanelResizer width={props.panelWidth} onWidthChange={props.onPanelWidthChange} gridRef={gridRef} />
      <span aria-hidden="true" className="flows-sheet-grab" />
      {props.footer ? (
        // The composer keeps one place in the tree under every view of the
        // panel (node, automation, review), so switching views never
        // remounts it and its conversation survives.
        <div className="flows-panel-shell">
          <div className="flows-phone-body flows-inspector-body flex min-h-0 flex-1 flex-col">{body}</div>
          <div className={props.sheet ? "flows-phone-composer" : "flows-inspector-composer"}>{props.footer}</div>
        </div>
      ) : (
        body
      )}
    </aside>
  )
}
