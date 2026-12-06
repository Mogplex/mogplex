"use client"

import { useMemo, useState, type ComponentType } from "react"
import { SidebarCollapse, SidebarExpand } from "iconoir-react"
import { SearchField } from "@/components/kit/controls"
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

const ICON_BUTTON_CLASS =
  "grid size-7 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)] disabled:pointer-events-none disabled:opacity-40"

function matches(query: string, ...parts: string[]) {
  return !query || parts.join(" ").toLowerCase().includes(query)
}

function PaletteRow({
  icon: Icon,
  label,
  description,
  testId,
  disabled,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  description: string
  testId: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={description}
      disabled={disabled}
      onClick={onClick}
      className="flex h-7 w-full shrink-0 items-center gap-[9px] rounded-lg px-2 text-left text-[13px] font-[450] text-[var(--text-2)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)] focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-3)]" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
}

function SectionLabel({ children }: { children: string }) {
  return <div className="mt-1 flex h-7 items-center px-2 text-xs text-[var(--text-4)]">{children}</div>
}

/**
 * The editor's node palette: search plus the node types grouped as
 * Triggers, Agents, Flow control, Data, and Actions, in 28px rows. Collapses
 * to a 44px strip.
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
        className="flex min-h-0 flex-col items-center gap-1 overflow-hidden border-r border-[var(--line)] bg-[var(--app-main)] py-2 font-sans"
      >
        <button
          type="button"
          onClick={() => onCollapse(false)}
          aria-label="Expand node palette"
          title="Expand node palette"
          className={ICON_BUTTON_CLASS}
        >
          <SidebarExpand className="size-3.5" />
        </button>
        <span aria-hidden="true" className="my-1 h-px w-5 bg-[var(--line)]" />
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
              className={ICON_BUTTON_CLASS}
            >
              <Icon className="size-3.5" />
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
      className="flex min-h-0 flex-col overflow-hidden border-r border-[var(--line)] bg-[var(--app-main)] font-sans"
    >
      <div className="flex items-center gap-1 px-2 pt-2 pb-1">
        <SearchField
          label="Search nodes"
          value={search}
          onChange={setSearch}
          placeholder="Search nodes…"
          className="flex-1"
          inputProps={{ id: "flow-node-search" }}
        />
        <button
          type="button"
          onClick={() => onCollapse(true)}
          aria-label="Collapse node palette"
          title="Collapse node palette"
          className={ICON_BUTTON_CLASS}
        >
          <SidebarCollapse className="size-3.5" />
        </button>
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto px-2 pb-2">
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
                disabled={addingDisabled}
                onClick={() => onAddNode(item.type, undefined, item.operation)}
              />
            ))}
          </section>
        ))}

        {nodeGroups.length === 0 && triggerPresets.length === 0 ? (
          <div className="mt-3 px-2 text-xs text-[var(--text-3)]">
            No nodes match &ldquo;{search.trim()}&rdquo;.
          </div>
        ) : null}
      </div>
    </aside>
  )
}
