"use client"

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, type ReactNode } from "react"
import { NavArrowRight } from "iconoir-react"
import { Button } from "@/components/ui/button"
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table"
import { EmptyState } from "@/components/kit/empty-state"
import { StatusDot, type StatusTone } from "@/components/kit/status-dot"
import type { JobsFilters, RealtimeConnection } from "@/hooks/use-observability"
import type { ObservabilityJob } from "@/lib/types"
import { presentWork, workDuration } from "@/lib/observability/work-presentation"
import { AutomationCostCell } from "@/components/observability/automation-presentation-cells"
import { timeAgo } from "@/lib/observability/formatters"
import { cn } from "@/lib/utils"
import { PaginationControls } from "./pagination-controls"
import { RunsControls } from "./runs-controls"
import { RunInspector, type RunActionReceipt } from "./run-inspector"
import type { WorkAction } from "./work-actions"

const STATUS_TONE: Record<string, StatusTone> = {
  success: "ok",
  failed: "bad",
  cancelled: "neutral",
  running: "info",
}

/** Dot, work, repository, state, started, cost, inspect. The docked inspector leaves every column in place. */
const COLUMNS = "14px minmax(0,1fr) 128px 104px 72px 64px 28px"

export function RunsSection({ jobs, jobsLoading, jobsTotal, jobsPages, jobFilters, isCurrentPendingView, connection, phoneRange, jobActionId, jobActionError, jobActionReceipt, loadError, onRefresh, onUpdateJobFilter, onRunJobAction }: {
  jobs: ObservabilityJob[]; jobsLoading: boolean; jobsTotal: number; jobsPages: number;
  jobFilters: JobsFilters; isCurrentPendingView: boolean; connection: RealtimeConnection; phoneRange?: ReactNode; jobActionId: string | null;
  jobActionError: string | null; jobActionReceipt?: RunActionReceipt | null; loadError?: unknown; onRefresh?: () => void;
  onUpdateJobFilter: (key: keyof JobsFilters, value: JobsFilters[keyof JobsFilters]) => void;
  onRunJobAction: (jobId: string, action: WorkAction) => Promise<void>;
}) {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const selected = params.get("run_id")
  const source = params.get("run_kind") ?? "flow"
  const previousSelected = useRef(selected)
  useEffect(() => {
    if (!selected && previousSelected.current) document.getElementById(`work-${previousSelected.current}`)?.focus()
    previousSelected.current = selected
  }, [selected])
  const select = (job?: ObservabilityJob) => {
    const next = new URLSearchParams(params)
    if (job) { next.set("run_id", job.id); next.set("run_kind", job.source_kind) }
    else { next.delete("run_id"); next.delete("run_kind") }
    router.push(`${pathname}?${next}`, { scroll: false })
  }
  return <section id="runs" tabIndex={-1} className="min-w-0 scroll-mt-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
    <RunsControls jobFilters={jobFilters} isCurrentPendingView={isCurrentPendingView} connection={connection} phoneRange={phoneRange} onUpdateJobFilter={onUpdateJobFilter} />
    {Boolean(loadError) && <div role="alert" className="app-panel mb-3 flex flex-wrap items-center gap-3 !py-3 text-sm"><p className="m-0">Runs could not be refreshed. Previously loaded results may be out of date.</p><Button variant="secondary" size="sm" onClick={onRefresh}>Try again</Button></div>}
    <div className="min-w-0">
      {/* Below 1024 the inspector covers the screen, so the list leaves the reading order. */}
      {/* The dock leaves the list room for every column from 1400; below that the run takes the pane. */}
      <div className={selected ? "hidden min-w-0 min-[1400px]:block" : "min-w-0"}>
        <DataTable columns={COLUMNS} data-testid="observe-runs-table">
          <DataTableHead>
            <DataTableHeadCell><span className="sr-only">State</span></DataTableHeadCell>
            <DataTableHeadCell>Work</DataTableHeadCell>
            <DataTableHeadCell>Repository</DataTableHeadCell>
            <DataTableHeadCell>State</DataTableHeadCell>
            <DataTableHeadCell align="end">Started</DataTableHeadCell>
            <DataTableHeadCell align="end">Cost</DataTableHeadCell>
            <DataTableHeadCell><span className="sr-only">Inspect</span></DataTableHeadCell>
          </DataTableHead>
          {jobsLoading && jobs.length === 0 ? <div role="status" aria-label="Loading runs" className="space-y-1">{[0, 1, 2].map((row) => <div key={row} className="h-11 animate-pulse rounded-lg bg-[var(--wash)]" />)}</div>
            : jobs.length === 0 ? <EmptyState title={loadError ? "Run history unavailable" : "No runs match this view"} text={loadError ? "Try refreshing when your connection is restored." : "Change the date range or filters. Runs appear here after you start work from a workspace, Slack, or an automation."} />
            : jobs.map((job) => {
              const work = presentWork(job, scope)
              const status = job.status
              const isSelected = selected === job.id
              return <DataTableRow key={job.id} data-testid={`observe-run-${job.id}`} selected={isSelected} className={cn("transition-[background-color] duration-150 hover:bg-[var(--wash)]", isSelected && "bg-[var(--wash)]")}>
                <DataCell variant="lead"><StatusDot tone={STATUS_TONE[status] ?? "warn"} pulse={status === "running"} /></DataCell>
                <DataCell variant="main" className="!block">
                  <button id={`work-${job.id}`} type="button" aria-current={isSelected ? "true" : undefined} className="block max-w-full truncate text-left text-sm font-medium text-[var(--text-1)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring" onClick={() => select(job)}>{work.title}</button>
                  <span className="block truncate text-xs text-[var(--text-3)]">{job.agent.name} · {job.source_type.replaceAll("_", " ")}</span>
                </DataCell>
                <DataCell deskOnly className="truncate text-[var(--text-2)]">{job.repo.full_name ?? "Repository unavailable"}</DataCell>
                <DataCell className="truncate text-[var(--text-2)]">{work.label}</DataCell>
                <DataCell variant="end" className="text-[var(--text-3)]">
                  <time dateTime={job.started_at ?? job.created_at} title={new Date(job.started_at ?? job.created_at).toLocaleString()}>{timeAgo(job.started_at ?? job.created_at)}</time>
                  <span className="block tabular-nums">{workDuration(job)}</span>
                </DataCell>
                <DataCell variant="num" deskOnly><AutomationCostCell status={status} costUsd={job.cost_usd} /></DataCell>
                <DataCell variant="end" className="!overflow-visible"><Button variant="ghost" size="icon-sm" className="rounded-md" aria-label={`Inspect ${work.title}`} onClick={() => select(job)}><NavArrowRight aria-hidden="true" /></Button></DataCell>
              </DataTableRow>
            })}
        </DataTable>
        <PaginationControls page={jobFilters.page} totalPages={jobsPages} total={jobsTotal} limit={jobFilters.limit} onChange={(page) => onUpdateJobFilter("page", page)} />
      </div>
      {selected && <RunInspector key={`${source}:${selected}`} id={selected} source={source} busy={jobActionId !== null} error={jobActionError} receipt={jobActionReceipt} onAction={onRunJobAction} onClose={() => select()} />}
    </div>
  </section>
}
