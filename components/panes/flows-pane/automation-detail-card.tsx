"use client"

import Link from "next/link"
import useSWR from "swr"
import { Bell, Clock, Code, Github } from "iconoir-react"
import { buttonVariants } from "@/components/ui/button"
import { SectionLabel } from "@/components/kit/controls"
import { StatTile, StatTiles } from "@/components/kit/stat-tiles"
import { cn } from "@/lib/utils"
import {
  automationAgentRuntime,
  automationRunsLast7d,
  formatAutomationAverageRun,
  formatAutomationRepositories,
  formatAutomationSuccessRate,
} from "@/lib/flows/automation-detail"
import {
  automationGraph,
  automationLifecycle,
  automationRepositories,
  automationTriggerLabel,
  formatRunCostUsd,
} from "@/lib/flows/automation-list"
import { formatRunClock, runDurationMs } from "@/lib/flows/node-presentation"
import { flowRunStatusLabel, formatRunSourceType } from "@/lib/flows/run-presentation"
import { resolveReviewedTargetLink } from "@/lib/flows/run-presentation-links"
import { timeAgo } from "@/lib/observability/formatters"
import type { Flow, FlowRunRecord } from "@/lib/types"
import { AutomationActionsMenu, type AutomationRowActions } from "./automation-actions-menu"
import { automationStatusIconState } from "./editor-header-switcher"
import { shortRunId } from "./run-replay-banner"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

const RECENT_RUNS = 4

const LIFECYCLE_LABEL = { live: "Live", paused: "Paused", draft: "Draft" } as const

const TRIGGER_ICON: Record<Flow["source_kind"], typeof Github> = {
  github: Github,
  schedule: Clock,
  slack: Bell,
  webhook: Code,
  api: Code,
}

const fetchRuns = async (url: string): Promise<FlowRunRecord[]> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`API error: ${response.status}`)
  const data: { runs?: FlowRunRecord[] } = await response.json()
  return data.runs ?? []
}

function runTitle(run: FlowRunRecord) {
  return resolveReviewedTargetLink(run)?.label ?? `#${shortRunId(run.id)} · ${formatRunSourceType(run.source_type)}`
}

function RecentRuns({ flowId, runsHref }: { flowId: string; runsHref: string }) {
  const { data: runs, error } = useSWR(`/api/flows/${flowId}/runs?limit=${RECENT_RUNS}`, fetchRuns)
  return (
    <div data-testid="automation-detail-runs">
      <SectionLabel className="px-1" meta={<Link href={runsHref} className="hover:text-[var(--text-1)]">View runs</Link>}>
        Recent runs
      </SectionLabel>
      {error ? <p className="m-0 px-1 text-xs text-[var(--text-3)]">Could not load runs.</p> : null}
      {runs === undefined && !error ? <p className="m-0 px-1 text-xs text-[var(--text-3)]">Loading runs…</p> : null}
      {runs?.length === 0 ? <p className="m-0 px-1 text-xs text-[var(--text-3)]">No runs yet.</p> : null}
      {runs?.slice(0, RECENT_RUNS).map((run) => (
        <div key={run.id} className="app-list-row px-1">
          <RunStatusIcon state={runStatusIconState(flowRunStatusLabel(run))} />
          <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-2)]">{runTitle(run)}</span>
          <span className="app-list-row-meta">
            {[timeAgo(run.started_at ?? run.created_at).replace(/ ago$/, ""), formatRunClock(runDurationMs(run)), formatRunCostUsd(run.cost_usd)]
              .filter((part) => part && part !== "—")
              .join(" · ")}
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * The selected automation beside the list on a wide screen, as the
 * automations-list board draws it: its state and version, name and
 * description, seven-day stats, what it runs on, its latest runs, and the way
 * into its editor.
 */
export function AutomationDetailCard({
  flow,
  accountLabel,
  actions,
}: {
  flow: Flow
  accountLabel: string | undefined
  actions: AutomationRowActions
}) {
  const lifecycle = automationLifecycle(flow)
  const version = flow.published_version?.version_number
  const runtime = automationAgentRuntime(automationGraph(flow))
  const TriggerIcon = TRIGGER_ICON[flow.source_kind] ?? Code

  return (
    <aside
      data-testid="automation-detail"
      aria-label={flow.name}
      className="automations-detail sticky top-0 flex min-w-0 flex-col gap-4 self-stretch border-l border-[var(--line)] pt-3 pb-4 pl-6"
    >
      <div className="-my-1 flex items-center gap-1.5">
        <span className="app-chip text-[var(--text-2)]">
          <RunStatusIcon state={automationStatusIconState(lifecycle, flow.last_run_status)} />
          {LIFECYCLE_LABEL[lifecycle]}
        </span>
        {version ? <span className="app-chip">v{version}</span> : null}
        <span className="flex-1" />
        <AutomationActionsMenu flow={flow} actions={actions} />
      </div>
      <div>
        <h2 className="app-page-title m-0 truncate">{flow.name}</h2>
        {flow.description ? <p className="m-0 mt-1 text-xs leading-5 text-[var(--text-3)]">{flow.description}</p> : null}
      </div>
      <StatTiles className="grid-cols-3">
        <StatTile label="Success" value={formatAutomationSuccessRate(flow.runs_7d)} />
        <StatTile label="Runs · 7d" value={automationRunsLast7d(flow.runs_7d)} />
        <StatTile label="Cost · 7d" value={formatRunCostUsd(flow.cost_7d_usd ?? 0)} />
      </StatTiles>
      <dl className="m-0 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px] leading-5">
        <dt className="text-[var(--text-3)]">Trigger</dt>
        <dd className="m-0 flex min-w-0 items-center gap-1.5 text-[var(--text-1)]">
          <TriggerIcon aria-hidden className="size-3.5 shrink-0 text-[var(--text-3)]" />
          <span className="truncate">{automationTriggerLabel(flow)}</span>
        </dd>
        <dt className="text-[var(--text-3)]">Repositories</dt>
        <dd className="m-0 truncate text-[var(--text-1)]">{formatAutomationRepositories(automationRepositories(flow), accountLabel)}</dd>
        {runtime.harness ? (
          <>
            <dt className="text-[var(--text-3)]">Harness</dt>
            <dd className="m-0 truncate text-[var(--text-1)]">{runtime.harness}</dd>
            <dt className="text-[var(--text-3)]">Model</dt>
            <dd className={cn("m-0 truncate text-[var(--text-1)]", runtime.model?.includes("/") && "font-mono text-xs leading-5")}>{runtime.model}</dd>
          </>
        ) : null}
        <dt className="text-[var(--text-3)]">Average run</dt>
        <dd className="m-0 truncate text-[var(--text-1)]">{formatAutomationAverageRun(flow.avg_cost_per_run_usd, flow.avg_duration_ms)}</dd>
      </dl>
      <RecentRuns flowId={flow.id} runsHref={actions.editorHref(flow.id, "runs")} />
      <Link
        href={actions.editorHref(flow.id)}
        data-testid="automation-detail-open"
        className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start")}
      >
        Open editor
      </Link>
    </aside>
  )
}
