"use client"

import { Fragment, type MouseEvent } from "react"
import { SectionLabel } from "@/components/kit/controls"
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table"
import { EmptyState } from "@/components/kit/empty-state"
import { StatusIcon } from "@/components/kit/status-icon"
import {
  automationLifecycle,
  automationNeedsAttention,
  automationRowIcon,
  automationSummaryLine,
  automationTriggerLabel,
  formatRunCostUsd,
} from "@/lib/flows/automation-list"
import { timeAgo } from "@/lib/observability/formatters"
import type { Flow } from "@/lib/types"
import { AutomationActionsMenu, type AutomationRowActions } from "./automation-actions-menu"
import { AutomationRunSparkline } from "./automation-run-sparkline"

export type { AutomationRowActions } from "./automation-actions-menu"

type AutomationStatus = "attention" | "live" | "paused" | "draft"

/** Rows group by state in this order; the label doubles as the status text. */
const STATUS_GROUPS: ReadonlyArray<{ status: AutomationStatus; label: string }> = [
  { status: "attention", label: "Needs attention" },
  { status: "live", label: "Live" },
  { status: "paused", label: "Paused" },
  { status: "draft", label: "Draft" },
]

const OUTCOME_LABEL: Record<string, string> = {
  success: "ok",
  failed: "failed",
  running: "running",
  pending: "queued",
  cancelled: "cancelled",
}

// The board's columns. Below 1280 there is no detail card, so the rows keep
// a trailing "…" for Duplicate and Delete (a deliberate addition to the board).
const COLUMNS = "14px minmax(0, 1fr) 136px 92px 64px 64px"
const COLUMNS_WITH_ACTIONS = `${COLUMNS} 28px`

function automationStatus(flow: Flow): AutomationStatus {
  return automationNeedsAttention(flow) ? "attention" : automationLifecycle(flow)
}

/** The automations in the order the table draws them: by state group, then as given. */
export function automationsInTableOrder(flows: readonly Flow[]): Flow[] {
  return STATUS_GROUPS.flatMap((group) => flows.filter((flow) => automationStatus(flow) === group.status))
}

function lastRunText(flow: Flow) {
  if (!flow.last_run_status || !flow.last_run_started_at) return "never"
  const outcome = OUTCOME_LABEL[flow.last_run_status] ?? OUTCOME_LABEL.pending
  return `${timeAgo(flow.last_run_started_at)} · ${outcome}`
}

/**
 * Where a row's click goes. With `onSelect`, a plain click selects the row (the
 * detail card shows it) and a double click opens it; a modified click (new
 * tab, new window) still follows the link.
 */
export type AutomationRowSelection = {
  selectedId: string | null
  onSelect: (flow: Flow) => void
  onOpen: (flow: Flow) => void
}

/**
 * A plain left click with the pointer. Keyboard activation (Enter, or a
 * screen reader's activate) arrives as a click with `detail` 0 and follows
 * the link, as do modified clicks.
 */
function plainClick(event: MouseEvent) {
  return event.detail > 0 && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

function AutomationRow({
  flow,
  group,
  accountLabel,
  actions,
  selection,
}: {
  flow: Flow
  group: (typeof STATUS_GROUPS)[number]
  accountLabel: string | undefined
  actions: AutomationRowActions
  selection: AutomationRowSelection | undefined
}) {
  return (
    <DataTableRow
      data-testid={`automation-row-${flow.id}`}
      selected={selection ? selection.selectedId === flow.id : undefined}
      onDoubleClick={selection ? () => selection.onOpen(flow) : undefined}
      link={{
        href: actions.editorHref(flow.id),
        linkLabel: flow.name,
        onClick: selection
          ? (event) => {
              if (!plainClick(event)) return
              event.preventDefault()
              selection.onSelect(flow)
            }
          : undefined,
      }}
    >
      <DataCell variant="lead">
        <StatusIcon state={automationRowIcon(flow)} label={group.label} data-testid="automation-status" />
      </DataCell>
      <DataCell variant="main" className="flex-col items-start gap-0">
        <span className="max-w-full truncate">{flow.name}</span>
        <span className="max-w-full truncate text-xs font-normal text-[var(--text-3)]">
          {automationSummaryLine(flow, accountLabel)}
        </span>
      </DataCell>
      <DataCell>{automationTriggerLabel(flow)}</DataCell>
      <DataCell variant="end">{lastRunText(flow)}</DataCell>
      <DataCell deskOnly className="lg:flex lg:justify-end">
        <AutomationRunSparkline days={flow.runs_7d} />
      </DataCell>
      <DataCell variant="end" deskOnly className="text-[var(--text-1)]">
        {formatRunCostUsd(flow.avg_cost_per_run_usd)}
      </DataCell>
      {selection ? null : (
        <DataCell variant="end" className="overflow-visible">
          <AutomationActionsMenu flow={flow} actions={actions} />
        </DataCell>
      )}
    </DataTableRow>
  )
}

/**
 * The automations table: 44px rows grouped by state, needs attention first.
 * A row opens its editor, or with a `selection` selects itself for the
 * detail card, which then carries the row's other actions; without one, a
 * trailing menu holds them.
 */
export function AutomationsTable({
  flows,
  accountLabels,
  actions,
  selection,
  emptyMessage,
}: {
  flows: Flow[]
  accountLabels: Map<number, string>
  actions: AutomationRowActions
  /** Set on a wide screen, where the list has a detail card beside it. */
  selection?: AutomationRowSelection
  emptyMessage: string
}) {
  const groups = STATUS_GROUPS.map((group) => ({
    ...group,
    flows: flows.filter((flow) => automationStatus(flow) === group.status),
  })).filter((group) => group.flows.length > 0)

  return (
    <DataTable data-testid="automations-table" columns={selection ? COLUMNS : COLUMNS_WITH_ACTIONS} className="pt-2">
      <DataTableHead>
        <DataTableHeadCell />
        <DataTableHeadCell>Automation</DataTableHeadCell>
        <DataTableHeadCell>Trigger</DataTableHeadCell>
        <DataTableHeadCell align="end">Last run</DataTableHeadCell>
        <DataTableHeadCell align="end">7 days</DataTableHeadCell>
        <DataTableHeadCell align="end">Cost / run</DataTableHeadCell>
        {selection ? null : (
          <DataTableHeadCell>
            <span className="sr-only">Actions</span>
          </DataTableHeadCell>
        )}
      </DataTableHead>
      {flows.length === 0 ? (
        <EmptyState data-testid="automations-table-empty" title={emptyMessage} />
      ) : null}
      {groups.map((group) => (
        // Labels and rows stay direct children of the table so its spacing rules apply.
        <Fragment key={group.status}>
          <SectionLabel>
            {group.label}
            <span className="app-count">{group.flows.length}</span>
          </SectionLabel>
          {group.flows.map((flow) => (
            <AutomationRow
              key={flow.id}
              flow={flow}
              group={group}
              accountLabel={accountLabels.get(flow.installation_id)}
              actions={actions}
              selection={selection}
            />
          ))}
        </Fragment>
      ))}
    </DataTable>
  )
}
