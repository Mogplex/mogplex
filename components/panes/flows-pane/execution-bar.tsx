"use client"

import { useId, useState } from "react"
import { NavArrowDown, NavArrowUp } from "iconoir-react"
import {
  flowRunStatusLabel,
  formatRunSourceType,
  type FlowRunStatusLabel,
} from "@/lib/flows/run-presentation"
import { formatRunClock, formatRunCost, summarizeRunForStrip } from "@/lib/flows/node-presentation"
import type { FlowRunRecord } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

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

const RUN_TIME = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

/** "02:00 · Schedule · 4 steps · 4m 12s · $0.42": one run on one line. */
function runFacts(run: FlowRunRecord) {
  const summary = summarizeRunForStrip(run)
  return [
    RUN_TIME.format(new Date(run.started_at || run.created_at)),
    formatRunSourceType(run.source_type),
    `${summary.steps} step${summary.steps === 1 ? "" : "s"}`,
    formatRunClock(summary.durationMs),
    formatRunCost(summary.costUsd),
  ].filter(Boolean).join(" · ")
}

function RunStatusChip({ status }: { status: string }) {
  return (
    <span data-testid="flow-run-status-chip" className="app-chip shrink-0 text-[var(--text-2)]">
      <RunStatusIcon state={runStatusIconState(status)} className="size-3" />
      {status}
    </span>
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
      <div className="flex h-11 min-w-0 items-center gap-2 pr-2 pl-4 text-xs whitespace-nowrap text-[var(--text-3)]">
        <span className="shrink-0">Last run</span>
        {latestFlowRun ? (
          <>
            <RunStatusChip status={latestFlowRunStatus ?? latestFlowRun.status} />
            <span className="min-w-0 truncate tabular-nums">{runFacts(latestFlowRun)}</span>
          </>
        ) : (
          <span className="min-w-0 truncate">No runs yet · publish and activate to start receiving events</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={onViewRuns} className="h-7 px-2.5 text-xs">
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
        <ul id={listId} aria-label="Recent runs" className="max-h-56 overflow-y-auto overscroll-contain border-t border-[var(--line)] px-1.5 py-1.5">
          {flowRuns.map((run) => {
            const status = flowRunStatusLabel(run)
            return (
              <li key={run.id}>
                <button
                  type="button"
                  data-testid={`flow-runs-strip-run-${run.id}`}
                  onClick={() => onSelectRun(run.id)}
                  className="app-list-row w-full text-left text-xs text-[var(--text-3)]"
                >
                  <RunStatusIcon state={runStatusIconState(status)} />
                  <span className="min-w-0 truncate text-[var(--text-2)] tabular-nums">{status} · {runFacts(run)}</span>
                  {run.repo?.full_name ? (
                    <span className="ml-auto truncate">{run.repo.full_name}</span>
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
