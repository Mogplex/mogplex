"use client"

import type { ComponentType } from "react"
import Link from "next/link"
import { Bell, Clock, Code, GitBranch, Github, MoreHoriz } from "iconoir-react"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  automationLifecycle,
  automationNeedsAttention,
  automationSummaryLine,
  automationTriggerLabel,
  formatRunCostUsd,
} from "@/lib/flows/automation-list"
import { timeAgo } from "@/lib/observability/formatters"
import type { Flow, FlowRunActivityDay } from "@/lib/types"

const STATUS_PRESENTATION = {
  live: { label: "Live", dot: "bg-accent-green" },
  paused: { label: "Paused", dot: "bg-muted-foreground/50" },
  draft: { label: "Draft", dot: "border border-muted-foreground bg-transparent" },
  attention: { label: "Needs attention", dot: "bg-accent-amber" },
} as const

const OUTCOME_PRESENTATION: Record<string, { label: string; className: string; dot: string }> = {
  success: { label: "ok", className: "text-accent-green", dot: "bg-accent-green" },
  failed: { label: "failed", className: "text-accent-red", dot: "bg-accent-red" },
  running: { label: "running", className: "text-primary", dot: "bg-primary" },
  pending: { label: "queued", className: "text-muted-foreground", dot: "bg-muted-foreground" },
  cancelled: { label: "cancelled", className: "text-muted-foreground", dot: "bg-muted-foreground" },
}

function triggerIcon(flow: Flow): ComponentType<{ className?: string }> {
  switch (flow.source_kind) {
    case "schedule":
      return Clock
    case "slack":
      return Bell
    case "api":
    case "webhook":
      return Code
    default:
      return automationTriggerLabel(flow) === "Dependabot PR" ? GitBranch : Github
  }
}

/** Seven daily bars; the failed share of each day is drawn in red. */
function RunBars({ days }: { days: FlowRunActivityDay[] | undefined }) {
  if (!days || days.every((day) => day.total === 0)) {
    return <span className="text-xs text-muted-foreground">No runs</span>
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
            <span className={day.total === 0 ? "bg-border" : "bg-accent-green/70"} style={{ height: height - failedHeight }} />
            {failedHeight > 0 ? (
              <span data-failed="true" className="bg-accent-red" style={{ height: failedHeight }} />
            ) : null}
          </span>
        )
      })}
    </span>
  )
}

function LastRun({ flow }: { flow: Flow }) {
  if (!flow.last_run_status || !flow.last_run_started_at) {
    return <span className="text-muted-foreground">never</span>
  }
  const outcome = OUTCOME_PRESENTATION[flow.last_run_status] ?? OUTCOME_PRESENTATION.pending
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" className={cn("size-[7px] rounded-full", outcome.dot)} />
      <span className="font-mono text-xs text-muted-foreground">{timeAgo(flow.last_run_started_at)}</span>
      <span className={cn("text-xs", outcome.className)}>{outcome.label}</span>
    </span>
  )
}

export type AutomationRowActions = {
  editorHref: (flowId: string, tab?: "runs") => string
  onOpen: (flowId: string) => void
  onDuplicate: (flow: Flow) => void
  onDelete: (flow: Flow) => void
}

/**
 * The automations table. A row opens its editor; the trailing menu holds the
 * row's other actions.
 */
export function AutomationsTable({
  flows,
  accountLabels,
  actions,
  emptyMessage,
}: {
  flows: Flow[]
  accountLabels: Map<number, string>
  actions: AutomationRowActions
  emptyMessage: string
}) {
  return (
    <table data-testid="automations-table" className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-b border-border text-left">
          {["Automation", "Trigger", "Status", "Last run", "7 days", "Cost / run", ""].map((heading) => (
            <th
              key={heading || "actions"}
              scope="col"
              className={cn(
                "ui-kicker px-3 py-2.5 font-medium",
                heading === "Automation" && "w-[34%]",
                heading === "Cost / run" && "text-right",
                heading === "" && "w-10",
              )}
            >
              {heading || <span className="sr-only">Actions</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {flows.length === 0 ? (
          <tr>
            <td colSpan={7} data-testid="automations-table-empty" className="px-3 py-10 text-center text-sm text-muted-foreground">
              {emptyMessage}
            </td>
          </tr>
        ) : null}
        {flows.map((flow) => {
          const status = automationNeedsAttention(flow) ? "attention" : automationLifecycle(flow)
          const presentation = STATUS_PRESENTATION[status]
          const Icon = triggerIcon(flow)
          return (
            <tr
              key={flow.id}
              data-testid={`automation-row-${flow.id}`}
              onClick={() => actions.onOpen(flow.id)}
              className="cursor-pointer border-b border-border/60 transition-colors hover:bg-accent/40"
            >
              <td className="px-3 py-3">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={actions.editorHref(flow.id)}
                      onClick={(event) => event.stopPropagation()}
                      className="block truncate font-medium text-foreground hover:underline"
                    >
                      {flow.name}
                    </Link>
                    <div className="truncate text-[11.5px] text-muted-foreground">
                      {automationSummaryLine(flow, accountLabels.get(flow.installation_id))}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3 text-muted-foreground">{automationTriggerLabel(flow)}</td>
              <td className="px-3 py-3">
                <span data-testid="automation-status" className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className={cn("size-[7px] rounded-full", presentation.dot)} />
                  {presentation.label}
                </span>
              </td>
              <td className="px-3 py-3"><LastRun flow={flow} /></td>
              <td className="px-3 py-3"><RunBars days={flow.runs_7d} /></td>
              <td className="px-3 py-3 text-right font-mono text-foreground">
                {formatRunCostUsd(flow.avg_cost_per_run_usd)}
              </td>
              <td className="px-1 py-3" onClick={(event) => event.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Actions for ${flow.name}`}
                    className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <MoreHoriz className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem asChild className="text-[13px]">
                      <Link href={actions.editorHref(flow.id)}>Open editor</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="text-[13px]">
                      <Link href={actions.editorHref(flow.id, "runs")}>View runs</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => actions.onDuplicate(flow)} className="text-[13px]">
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(flow)} className="text-[13px]">
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
