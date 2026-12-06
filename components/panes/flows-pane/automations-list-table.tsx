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
import { StatusDot, type StatusTone } from "@/components/kit/status-dot"
import {
  automationLifecycle,
  automationNeedsAttention,
  automationSummaryLine,
  automationTriggerLabel,
  formatRunCostUsd,
} from "@/lib/flows/automation-list"
import { timeAgo } from "@/lib/observability/formatters"
import type { Flow, FlowRunActivityDay } from "@/lib/types"
import { AutomationActionsMenu, type AutomationRowActions } from "./automation-actions-menu"

export type { AutomationRowActions } from "./automation-actions-menu"

type AutomationStatus = "attention" | "live" | "paused" | "draft"

/** Rows group by state in this order; the label doubles as the status text. */
const STATUS_GROUPS: ReadonlyArray<{ status: AutomationStatus; label: string; tone: StatusTone }> = [
  { status: "attention", label: "Needs attention", tone: "warn" },
  { status: "live", label: "Live", tone: "ok" },
  { status: "paused", label: "Paused", tone: "neutral" },
  { status: "draft", label: "Draft", tone: "empty" },
]

const OUTCOME_LABEL: Record<string, string> = {
  success: "ok",
  failed: "failed",
  running: "running",
  pending: "queued",
  cancelled: "cancelled",
}

const COLUMNS = "14px minmax(0, 1fr) 136px 112px 64px 72px 28px"

function automationStatus(flow: Flow): AutomationStatus {
  return automationNeedsAttention(flow) ? "attention" : automationLifecycle(flow)
}

/** The automations in the order the table draws them: by state group, then as given. */
export function automationsInTableOrder(flows: readonly Flow[]): Flow[] {
  return STATUS_GROUPS.flatMap((group) => flows.filter((flow) => automationStatus(flow) === group.status))
}

/** Seven daily bars; the failed share of each day is drawn in red. */
function RunBars({ days }: { days: FlowRunActivityDay[] | undefined }) {
  if (!days || days.every((day) => day.total === 0)) {
    return <span className="text-[var(--text-4)]">No runs</span>
  }
  const peak = Math.max(...days.map((day) => day.total))
  const total = days.reduce((sum, day) => sum + day.total, 0)
  const failed = days.reduce((sum, day) => sum + day.failed, 0)
  return (
    <span
      role="img"
      aria-label={`${total} run${total === 1 ? "" : "s"} in 7 days, ${failed} failed`}
      data-testid="automation-run-bars"
      className="inline-flex h-[18px] items-end gap-0.5"
    >
      {days.map((day, index) => {
        const height = day.total === 0 ? 2 : Math.max(4, Math.round((day.total / peak) * 18))
        const failedHeight = day.total === 0 ? 0 : Math.round((day.failed / day.total) * height)
        return (
          // Fixed seven-day buckets never reorder, so the index is a stable key.
          <span key={index} className="flex w-[5px] flex-col justify-end overflow-hidden rounded-[1px]" style={{ height }}>
            <span className={day.total === 0 ? "bg-[var(--line)]" : "bg-[var(--text-4)]"} style={{ height: height - failedHeight }} />
            {failedHeight > 0 ? (
              <span data-failed="true" className="bg-[var(--bad)]" style={{ height: failedHeight }} />
            ) : null}
          </span>
        )
      })}
    </span>
  )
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
        <StatusDot tone={group.tone} label={group.label} data-testid="automation-status" />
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
        <RunBars days={flow.runs_7d} />
      </DataCell>
      <DataCell variant="end" deskOnly className="text-[var(--text-1)]">
        {formatRunCostUsd(flow.avg_cost_per_run_usd)}
      </DataCell>
      <DataCell variant="end" className="overflow-visible">
        <AutomationActionsMenu flow={flow} actions={actions} />
      </DataCell>
    </DataTableRow>
  )
}

/**
 * The automations table: 44px rows grouped by state (needs attention first)
 * when more than one state is showing. A row opens its editor, or with a
 * `selection` selects itself for the detail card; the trailing menu holds the
 * row's other actions.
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
  const labelled = groups.length > 1

  return (
    <DataTable data-testid="automations-table" columns={COLUMNS} className="pt-2">
      <DataTableHead>
        <DataTableHeadCell />
        <DataTableHeadCell>Automation</DataTableHeadCell>
        <DataTableHeadCell>Trigger</DataTableHeadCell>
        <DataTableHeadCell align="end">Last run</DataTableHeadCell>
        <DataTableHeadCell align="end">7 days</DataTableHeadCell>
        <DataTableHeadCell align="end">Cost / run</DataTableHeadCell>
        <DataTableHeadCell>
          <span className="sr-only">Actions</span>
        </DataTableHeadCell>
      </DataTableHead>
      {flows.length === 0 ? (
        <EmptyState data-testid="automations-table-empty" title={emptyMessage} />
      ) : null}
      {groups.map((group) => (
        // Labels and rows stay direct children of the table so its spacing rules apply.
        <Fragment key={group.status}>
          {labelled ? (
            <SectionLabel>
              {group.label}
              <span className="app-count">{group.flows.length}</span>
            </SectionLabel>
          ) : null}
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
