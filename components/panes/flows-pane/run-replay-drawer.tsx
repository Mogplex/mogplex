"use client"

import { NavArrowDown, NavArrowUp } from "iconoir-react"
import { cn } from "@/lib/utils"
import { formatRunClock, formatRunCost, runDurationMs } from "@/lib/flows/node-presentation"
import { flowRunStatusLabel, formatRunSourceType } from "@/lib/flows/run-presentation"
import type { ReplayLogLine, RunReplayFrame, RunReplayStep } from "@/lib/flows/run-replay"
import type { FlowRunRecord } from "@/lib/types"
import { replayStatusDotClass, runClockTime, shortRunId } from "./run-replay-banner"
import { ReplayLogsPanel, ReplayOutputPanel, ReplayScrubber, ReplayStepsPanel } from "./run-replay-panels"
import type { ReplayDrawerTab } from "./use-run-replay"

const TABS: Array<{ id: ReplayDrawerTab; label: string }> = [
  { id: "runs", label: "Runs" },
  { id: "steps", label: "Steps" },
  { id: "logs", label: "Logs" },
  { id: "output", label: "Output" },
]

export type RunReplayDrawerProps = {
  flowRuns: FlowRunRecord[]
  run: FlowRunRecord | null
  steps: RunReplayStep[]
  frame: RunReplayFrame
  logs: ReplayLogLine[]
  /** The step the Output tab shows: the selected node's, else the current one. */
  outputStep: RunReplayStep | null
  tab: ReplayDrawerTab
  onTabChange: (tab: ReplayDrawerTab) => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onSelectRun: (runId: string) => void
  onCursorChange: (cursor: number) => void
  /** Moves the scrubber to a step and selects its node. */
  onSelectStep: (index: number) => void
  /**
   * Phone: a bottom sheet with a grab handle that folds it, and no Runs tab
   * (the Runs view in the header lists them).
   */
  phone?: boolean
}

function RecentRunsSummary({ runs }: { runs: FlowRunRecord[] }) {
  const ok = runs.filter((run) => run.status === "success").length
  const failed = runs.filter((run) => run.status === "failed").length
  const cost = runs.reduce((sum, run) => sum + (run.cost_usd ?? 0), 0)
  return (
    <span className="hidden truncate @3xl/flows:inline">
      Recent · <b className="font-medium text-foreground">{runs.length} run{runs.length === 1 ? "" : "s"}</b> · {ok} ok · {failed} failed ·{" "}
      <span className="font-mono">{formatRunCost(cost) ?? "$0.00"}</span>
    </span>
  )
}

function RunsList({ runs, selectedRunId, onSelectRun }: { runs: FlowRunRecord[]; selectedRunId: string | null; onSelectRun: (runId: string) => void }) {
  return (
    <ul aria-label="Runs" className="flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain border-r border-border p-1.5">
      {runs.map((run) => (
        <li key={run.id}>
          <button
            type="button"
            data-testid={`flow-replay-run-${run.id}`}
            aria-current={run.id === selectedRunId ? "true" : undefined}
            onClick={() => onSelectRun(run.id)}
            className={cn(
              "grid w-full grid-cols-[10px_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent",
              run.id === selectedRunId && "bg-accent",
            )}
          >
            <span aria-hidden className={cn("size-2 rounded-full", replayStatusDotClass(flowRunStatusLabel(run)))} />
            <span className="truncate">
              <span className="font-mono">#{shortRunId(run.id)}</span> · {formatRunSourceType(run.source_type)} · {runClockTime(run)}
            </span>
            <span className="font-mono text-muted-foreground">{formatRunClock(runDurationMs(run)) ?? ""}</span>
            <span className="min-w-10 text-right font-mono text-muted-foreground">{formatRunCost(run.cost_usd) ?? ""}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * The runs drawer under a replayed canvas: Runs | Steps | Logs | Output, each
 * read through the scrubber, so moving it moves the canvas and the panels.
 */
export function RunReplayDrawer(props: RunReplayDrawerProps) {
  const { frame, steps, phone } = props
  const tab = phone && props.tab === "runs" ? "steps" : props.tab
  const tabs = phone ? TABS.filter((item) => item.id !== "runs") : TABS
  const scrubber = <ReplayScrubber steps={steps} frame={frame} onCursorChange={props.onCursorChange} />
  const stepsPanel = <ReplayStepsPanel steps={steps} frame={frame} logs={props.logs} onSelectStep={props.onSelectStep} />

  return (
    <section
      aria-label="Runs drawer"
      data-testid="flow-replay-drawer"
      data-expanded={props.expanded ? "true" : "false"}
      data-variant={phone ? "sheet" : undefined}
      className={cn("flows-replay-drawer flex flex-none flex-col border-t border-border bg-card", props.expanded && "h-[250px]")}
    >
      {phone ? (
        <button
          type="button"
          aria-expanded={props.expanded}
          aria-label={props.expanded ? "Collapse runs drawer" : "Expand runs drawer"}
          onClick={() => props.onExpandedChange(!props.expanded)}
          className="flex h-4 w-full flex-none items-end justify-center"
        >
          <span aria-hidden className="h-1 w-8 rounded-full bg-[var(--line)]" />
        </button>
      ) : null}
      <div className="flows-replay-drawer-tabs flex h-[38px] flex-none items-center justify-between gap-3 border-b border-border px-3">
        <div role="tablist" aria-label="Run views" className="flex items-center gap-0.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                props.onTabChange(item.id)
                props.onExpandedChange(true)
              }}
              className={cn(
                "h-7 rounded-md px-2.5 text-[12.5px] font-medium transition-colors",
                tab === item.id ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={cn("flex min-w-0 items-center gap-2.5 text-xs text-muted-foreground", phone && "hidden")}>
          <RecentRunsSummary runs={props.flowRuns} />
          <button
            type="button"
            aria-expanded={props.expanded}
            aria-label={props.expanded ? "Collapse runs drawer" : "Expand runs drawer"}
            onClick={() => props.onExpandedChange(!props.expanded)}
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {props.expanded ? <NavArrowDown aria-hidden className="size-4" /> : <NavArrowUp aria-hidden className="size-4" />}
          </button>
        </div>
      </div>
      {props.expanded ? (
        <div role="tabpanel" aria-label={TABS.find((item) => item.id === tab)?.label} className={cn("grid min-h-0 flex-1", tab === "runs" && "grid-cols-[minmax(240px,380px)_minmax(0,1fr)]")}>
          {tab === "runs" ? <RunsList runs={props.flowRuns} selectedRunId={props.run?.id ?? null} onSelectRun={props.onSelectRun} /> : null}
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 py-2.5">
            {tab === "output" ? null : scrubber}
            {tab === "runs" || tab === "steps" ? stepsPanel : null}
            {tab === "logs" ? <ReplayLogsPanel logs={props.logs} frame={frame} /> : null}
            {tab === "output" ? <ReplayOutputPanel step={props.outputStep} run={props.run} /> : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
