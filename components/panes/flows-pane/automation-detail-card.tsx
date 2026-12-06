"use client"

import Link from "next/link"
import useSWR from "swr"
import { Bell, Clock, Code, Github } from "iconoir-react"
import { buttonVariants } from "@/components/ui/button"
import { SectionLabel } from "@/components/kit/controls"
import { StatTile, StatTiles } from "@/components/kit/stat-tiles"
import { useUser } from "@/hooks/use-user"
import { cn } from "@/lib/utils"
import {
  automationAgentRuntime,
  automationRunLabel,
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
import { flowRunStatusLabel } from "@/lib/flows/run-presentation"
import { timeAgo } from "@/lib/observability/formatters"
import type { Flow, FlowRunRecord } from "@/lib/types"
import { AutomationActionsMenu, type AutomationRowActions } from "./automation-actions-menu"
import { automationStatusIconState } from "./editor-header-switcher"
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
      {runs?.slice(0, RECENT_RUNS).map((run) => {
        const label = automationRunLabel(run)
        return (
          <div key={run.id} data-testid="automation-detail-run" className="app-list-row px-1">
            <RunStatusIcon state={runStatusIconState(flowRunStatusLabel(run))} />
            <span title={label} className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-2)]">{label}</span>
            <span className="app-list-row-meta">
              {[timeAgo(run.started_at ?? run.created_at).replace(/ ago$/, ""), formatRunCostUsd(run.cost_usd)]
                .filter((part) => part && part !== "—")
                .join(" · ")}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function AutomationDetailProps({ flow, accountLabel }: { flow: Flow; accountLabel: string | undefined }) {
  const runtime = automationAgentRuntime(automationGraph(flow))
  const TriggerIcon = TRIGGER_ICON[flow.source_kind] ?? Code
  const { user } = useUser()
  // The list holds only the viewer's own automations, so the owner is the
  // viewer; anything else shows no owner rather than a raw id.
  const owner = user?.id === flow.user_id ? user.name || user.username : null
  return (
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
      {owner ? (
        <>
          <dt className="text-[var(--text-3)]">Owner</dt>
          <dd className="m-0 truncate text-[var(--text-1)]">{owner}</dd>
        </>
      ) : null}
    </dl>
  )
}

/**
 * The selected automation beside the list on a wide screen, as the
 * automations-list board draws it: its state and version, name and
 * description, seven-day stats, what it runs on, its latest runs, and the way
 * into its editor. The card sticks at the top of the pane and is never taller
 * than the window; past that its body scrolls inside it. The 6rem its height
 * gives up is the shell around the pane: the top bar above it, the status bar
 * below it and the pane's own inset. Its Open editor foot
 * is sticky at the bottom of the pane, so it is in reach before the card
 * sticks too.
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

  return (
    <div className="min-w-0 self-stretch border-l border-[var(--line)] pl-6">
      <aside
        data-testid="automation-detail"
        aria-label={flow.name}
        className="automations-detail sticky top-0 flex max-h-[calc(100dvh-6rem)] min-w-0 flex-col pt-3"
      >
        <div data-testid="automation-detail-body" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-1 pb-2">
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
        <AutomationDetailProps flow={flow} accountLabel={accountLabel} />
        <RecentRuns flowId={flow.id} runsHref={actions.editorHref(flow.id, "runs")} />
        </div>
        <div className="sticky bottom-0 bg-[var(--app-main)] pt-2 pb-4">
          <Link
            href={actions.editorHref(flow.id)}
            data-testid="automation-detail-open"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            Open editor
          </Link>
        </div>
      </aside>
    </div>
  )
}
