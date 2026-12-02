"use client"

import { useMemo, useState, type ComponentType } from "react"
import { Search, SidebarCollapse, SidebarExpand } from "iconoir-react"
import { cn } from "@/lib/utils"
import type { FlowActionOperation, FlowNodeType } from "@/lib/types"
import { FLOW_NODE_LIBRARY_GROUPS, TRIGGER_PRESETS } from "./constants"
import type { FlowNodeLibraryItem } from "./types"

type TriggerPreset = (typeof TRIGGER_PRESETS)[number]

export interface NodeLibrarySidebarProps {
  sidebarCollapsed: boolean
  onCollapse: (collapsed: boolean) => void
  /** Presets rewrite the existing trigger; without one they are disabled. */
  hasTrigger: boolean
  onApplyTriggerPreset: (preset: TriggerPreset) => void
  onAddNode: (
    type: Exclude<FlowNodeType, "start" | "end">,
    position?: { x: number; y: number },
    operation?: FlowActionOperation,
  ) => void
  /** Nothing can be added while the draft is read-only (a replay or a version diff). */
  addingDisabled?: boolean
}

const PALETTE_ICON_CLASS =
  "grid size-7 shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground"

function iconToneClass(item: { type?: string }) {
  return item.type === "agent" ? "text-primary" : undefined
}

function matches(query: string, ...parts: string[]) {
  return !query || parts.join(" ").toLowerCase().includes(query)
}

function PaletteRow({
  icon: Icon,
  label,
  description,
  testId,
  disabled,
  iconClassName,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  description: string
  testId: string
  disabled?: boolean
  iconClassName?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={description}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
    >
      <span aria-hidden="true" className={cn(PALETTE_ICON_CLASS, iconClassName)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
}

function SectionLabel({ children }: { children: string }) {
  return <div className="ui-kicker px-2 pt-3 pb-1">{children}</div>
}

/**
 * The editor's node palette: search plus the node types grouped as
 * Triggers, Agents, Flow control, Data, and Actions. Collapses to a 44px strip.
 */
export function NodeLibrarySidebar({
  sidebarCollapsed,
  onCollapse,
  hasTrigger,
  onApplyTriggerPreset,
  onAddNode,
  addingDisabled = false,
}: NodeLibrarySidebarProps) {
  const [search, setSearch] = useState("")
  const query = search.trim().toLowerCase()

  const triggerPresets = useMemo(
    () => TRIGGER_PRESETS.filter((preset) => matches(query, preset.label, preset.description, "trigger")),
    [query],
  )
  const nodeGroups = useMemo(
    () =>
      FLOW_NODE_LIBRARY_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => matches(query, item.label, item.description, group.label)),
      })).filter((group) => group.items.length > 0),
    [query],
  )

  if (sidebarCollapsed) {
    const stripItems: FlowNodeLibraryItem[] = FLOW_NODE_LIBRARY_GROUPS.slice(0, 2).flatMap((group) => group.items)
    return (
      <aside
        aria-label="Nodes"
        data-testid="flow-node-library"
        data-collapsed="true"
        className="flex min-h-0 flex-col items-center gap-1.5 overflow-hidden border-r border-border bg-sidebar py-2.5 font-sans"
      >
        <button
          type="button"
          onClick={() => onCollapse(false)}
          aria-label="Expand node palette"
          title="Expand node palette"
          className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <SidebarExpand className="size-4" />
        </button>
        <span aria-hidden="true" className="my-1 h-px w-5 bg-border" />
        {stripItems.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.testId}
              type="button"
              aria-label={`Add ${item.label}`}
              title={`Add ${item.label}`}
              disabled={addingDisabled}
              onClick={() => onAddNode(item.type, undefined, item.operation)}
              className={cn(PALETTE_ICON_CLASS, "transition-colors hover:border-foreground/25 hover:text-foreground disabled:pointer-events-none disabled:opacity-40", iconToneClass(item))}
            >
              <Icon className="size-4" />
            </button>
          )
        })}
      </aside>
    )
  }

  return (
    <aside
      aria-label="Nodes"
      data-testid="flow-node-library"
      className="flex min-h-0 flex-col overflow-hidden border-r border-border bg-sidebar font-sans"
    >
      <div className="flex flex-col gap-1.5 px-2 pt-2.5 pb-1">
        <div className="flex items-center justify-between pl-0.5">
          <label htmlFor="flow-node-search" className="ui-kicker">
            Nodes
          </label>
          <button
            type="button"
            onClick={() => onCollapse(true)}
            aria-label="Collapse node palette"
            title="Collapse node palette"
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <SidebarCollapse className="size-3.5" />
          </button>
        </div>
        <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-secondary px-2.5 text-muted-foreground focus-within:border-ring focus-within:text-foreground">
          <Search aria-hidden="true" className="size-3.5 shrink-0" />
          <input
            id="flow-node-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search nodes…"
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-foreground shadow-none outline-none placeholder:text-muted-foreground"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {triggerPresets.length > 0 ? (
          <section aria-label="Triggers">
            <SectionLabel>Triggers</SectionLabel>
            {triggerPresets.map((preset) => (
              <PaletteRow
                key={preset.id}
                icon={preset.icon}
                label={preset.label}
                description={`${preset.description}. Replaces the current trigger.`}
                testId={`flow-trigger-preset-${preset.id}`}
                disabled={!hasTrigger || addingDisabled}
                onClick={() => onApplyTriggerPreset(preset)}
              />
            ))}
          </section>
        ) : null}

        {nodeGroups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <SectionLabel>{group.label}</SectionLabel>
            {group.items.map((item) => (
              <PaletteRow
                key={item.testId}
                icon={item.icon}
                label={item.label}
                description={item.description}
                testId={`flow-library-add-${item.testId}`}
                iconClassName={iconToneClass(item)}
                disabled={addingDisabled}
                onClick={() => onAddNode(item.type, undefined, item.operation)}
              />
            ))}
          </section>
        ))}

        {nodeGroups.length === 0 && triggerPresets.length === 0 ? (
          <div className="mx-1 mt-3 rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
            No nodes match &ldquo;{search.trim()}&rdquo;.
          </div>
        ) : null}
      </div>

      <div className="border-t border-border px-3 py-2 text-[11.5px] text-muted-foreground">
        Click to add, or right-click an edge.
      </div>
    </aside>
  )
}
