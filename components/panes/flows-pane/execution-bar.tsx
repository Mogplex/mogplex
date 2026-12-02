"use client"

import { useId, useState } from "react"
import { NavArrowDown, NavArrowUp } from "iconoir-react"
import { cn } from "@/lib/utils"
import {
  flowRunStatusLabel,
  formatRunSourceType,
  runStatusTone,
  type FlowRunStatusLabel,
} from "@/lib/flows/run-presentation"
import { formatRunClock, formatRunCost, summarizeRunForStrip } from "@/lib/flows/node-presentation"
import type { FlowRunRecord } from "@/lib/types"
import { Button } from "@/components/ui/button"

export interface ExecutionBarProps {
  flowRuns: FlowRunRecord[]
  latestFlowRun: FlowRunRecord | null
  latestFlowRunStatus: FlowRunStatusLabel | null
  /** Opens the full Runs view. */
  onViewRuns: () => void
  /**
   * Picks a run from the expanded list. Today this opens the run details
   * dialog; run replay on the canvas takes over this seam.
   */
  onSelectRun: (runId: string) => void
}

function runTime(run: FlowRunRecord) {
  return new Date(run.started_at || run.created_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })
}

function RunFacts({ run }: { run: FlowRunRecord }) {
  const summary = summarizeRunForStrip(run)
  const facts = [
    formatRunSourceType(run.source_type),
    `${summary.steps} step${summary.steps === 1 ? "" : "s"}`,
    formatRunClock(summary.durationMs),
    formatRunCost(summary.costUsd),
  ].filter((fact): fact is string => Boolean(fact))
  return (
    <>
      <span className="shrink-0 font-mono">{runTime(run)}</span>
      {facts.map((fact) => (
        <span key={fact} className="flex min-w-0 shrink-0 items-center gap-2">
          <span aria-hidden>·</span>
          <span className="truncate">{fact}</span>
        </span>
      ))}
    </>
  )
}

/**
 * Runs as a strip under the canvas: one row with the last run's outcome,
 * time and cost, expanding to the recent runs list.
 */
export function ExecutionBar({
  flowRuns,
  latestFlowRun,
  latestFlowRunStatus,
  onViewRuns,
  onSelectRun,
}: ExecutionBarProps) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()

  return (
    <div data-testid="flow-execution-log" data-expanded={expanded ? "true" : "false"} className="flows-runs-strip">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2.5 text-xs text-muted-foreground">
          <span className="font-mono text-[10.5px] font-medium tracking-[0.12em] uppercase">Last run</span>
          {latestFlowRun ? (
            <>
              <span className={cn("flows-runs-strip-chip", runStatusTone(latestFlowRunStatus ?? latestFlowRun.status))}>
                {latestFlowRunStatus}
              </span>
              <RunFacts run={latestFlowRun} />
            </>
          ) : (
            <span>No runs yet · publish and activate to start receiving events</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={onViewRuns} className="h-8 px-2.5 text-xs">
            Open runs
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={expanded ? "Collapse runs" : "Expand runs"}
            data-testid="flow-runs-strip-toggle"
            disabled={flowRuns.length === 0}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? <NavArrowDown aria-hidden /> : <NavArrowUp aria-hidden />}
          </Button>
        </div>
      </div>
      {expanded ? (
        <ul id={listId} aria-label="Recent runs" className="max-h-56 overflow-y-auto overscroll-contain border-t border-border px-1.5 py-1.5">
          {flowRuns.map((run) => {
            const status = flowRunStatusLabel(run)
            return (
              <li key={run.id}>
                <button
                  type="button"
                  data-testid={`flow-runs-strip-run-${run.id}`}
                  onClick={() => onSelectRun(run.id)}
                  className="flex w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:outline-none"
                >
                  <span className={cn("flows-runs-strip-chip shrink-0", runStatusTone(status))}>{status}</span>
                  <RunFacts run={run} />
                  {run.repo?.full_name ? (
                    <span className="ml-auto truncate font-mono">{run.repo.full_name}</span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
