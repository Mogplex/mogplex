"use client"

import type { PointerEvent } from "react"
import { cn } from "@/lib/utils"
import { formatRunCost } from "@/lib/flows/node-presentation"
import { formatDuration, formatJson } from "@/lib/flows/run-presentation"
import { resolveReviewedTargetLink } from "@/lib/flows/run-presentation-links"
import {
  formatReplayClock,
  type ReplayLogLine,
  type RunReplayFrame,
  type RunReplayStep,
} from "@/lib/flows/run-replay"
import type { FlowRunRecord } from "@/lib/types"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

const STEP_KICKERS: Record<string, string> = {
  start: "Trigger",
  agent: "Agent",
  action: "Action",
  condition: "If",
  classify: "Classify",
  parallel: "Parallel",
  join: "Join",
  delay: "Wait",
  await_event: "Await event",
  set_variable: "Set variable",
  transform: "Transform",
  end: "End",
}

const PRE_CLASS =
  "overflow-auto rounded-md border border-border bg-background px-3 py-2 font-mono text-[11.5px] leading-5 whitespace-pre-wrap break-words text-muted-foreground"

/** The board's neutral bar: reached steps are hairline wells, the current one is filled. */
function segmentClass(index: number, cursor: number) {
  if (index === cursor - 1) return "bg-[var(--text-4)]"
  return cn("bg-[var(--wash)] shadow-[inset_0_0_0_1px_var(--line)]", index >= cursor && "opacity-50")
}

/**
 * Where each step boundary sits on the bar, 0..1. Segments are sized by
 * duration, with a floor so a 200ms step stays wide enough to see and hit.
 */
function stepBoundaries(steps: RunReplayStep[]) {
  const durations = steps.map((step) => Math.max(step.durationMs ?? 0, 0))
  const longest = Math.max(1, ...durations)
  const weights = durations.map((duration) => Math.max(duration, longest * 0.04))
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1
  const boundaries = [0]
  for (const weight of weights) boundaries.push((boundaries.at(-1) ?? 0) + weight / total)
  return boundaries
}

function nearestBoundary(boundaries: number[], fraction: number) {
  let nearest = 0
  for (let index = 1; index < boundaries.length; index += 1) {
    if (Math.abs(boundaries[index] - fraction) < Math.abs(boundaries[nearest] - fraction)) nearest = index
  }
  return nearest
}

/**
 * The run's steps as a bar, one segment per step sized by its duration.
 * Pointing at the bar or using the keys on its range input moves the cursor
 * from step boundary to step boundary, and the canvas follows.
 */
export function ReplayScrubber({
  steps,
  frame,
  onCursorChange,
}: {
  steps: RunReplayStep[]
  frame: RunReplayFrame
  onCursorChange: (cursor: number) => void
}) {
  const boundaries = stepBoundaries(steps)
  const valueText = frame.currentStep
    ? `Step ${frame.cursor} of ${steps.length} · ${frame.currentStep.label}`
    : `Before the first step of ${steps.length}`
  const seek = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width <= 0) return
    onCursorChange(nearestBoundary(boundaries, (event.clientX - box.left) / box.width))
  }
  return (
    <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
      <span className="font-sans text-xs">Steps</span>
      <div
        className="flows-replay-scrubber relative h-4 flex-1 cursor-pointer touch-none"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          seek(event)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event)
        }}
      >
        <div aria-hidden className="absolute inset-x-0 top-1 flex h-2 gap-0.5">
          {steps.map((step, index) => (
            <span
              key={step.id}
              data-testid="flow-replay-scrubber-segment"
              className={cn("h-full min-w-1.5 rounded-[2px]", segmentClass(index, frame.cursor))}
              style={{ width: `${(boundaries[index + 1] - boundaries[index]) * 100}%` }}
            />
          ))}
        </div>
        <span
          aria-hidden
          className="flows-replay-scrubber-marker"
          style={{ left: `${(boundaries[frame.cursor] ?? 0) * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={steps.length}
          step={1}
          value={frame.cursor}
          aria-label="Replay position"
          aria-valuetext={valueText}
          onChange={(event) => onCursorChange(Number(event.target.value))}
          className="pointer-events-none absolute inset-0 h-4 w-full opacity-0"
        />
      </div>
      <span className="shrink-0 font-mono">
        {formatReplayClock(frame.elapsedMs)} / {formatReplayClock(frame.totalMs)}
      </span>
    </div>
  )
}

/** Steps up to the scrubber, with the current failure's error and logs under it. */
export function ReplayStepsPanel({
  steps,
  frame,
  logs,
  onSelectStep,
}: {
  steps: RunReplayStep[]
  frame: RunReplayFrame
  logs: ReplayLogLine[]
  onSelectStep: (index: number) => void
}) {
  const current = frame.currentStep
  const currentLogs = current?.status === "failed" ? logs.filter((line) => line.nodeId === current.nodeId) : []
  return (
    <div className="flex min-h-0 flex-col gap-1">
      {steps.length === 0 ? <p className="py-2 text-xs text-muted-foreground">This run recorded no steps.</p> : null}
      {steps.map((step, index) => (
        <button
          key={step.id}
          type="button"
          data-testid={`flow-replay-step-${step.nodeId}`}
          aria-current={index === frame.cursor - 1 ? "step" : undefined}
          onClick={() => onSelectStep(index)}
          className={cn(
            "grid h-9 w-full grid-cols-[14px_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-lg px-2 text-left text-[13px] text-[var(--text-2)] transition-colors hover:bg-[var(--wash)]",
            index === frame.cursor - 1 && "bg-[var(--wash)]",
            index >= frame.cursor && "opacity-50",
          )}
        >
          <RunStatusIcon state={runStatusIconState(step.status)} />
          <span className="truncate">
            {STEP_KICKERS[step.nodeType] ?? "Node"} · {step.label}
            {step.error ? <span className="text-[var(--flows-tone-danger-text)]"> · {step.error.split("\n")[0]}</span> : null}
          </span>
          <span className="text-xs text-[var(--text-3)] tabular-nums">{step.status === "running" ? "running" : formatDuration(step.durationMs)}</span>
          <span className="min-w-10 text-right text-xs text-[var(--text-3)] tabular-nums">{formatRunCost(step.costUsd) ?? ""}</span>
        </button>
      ))}
      {currentLogs.length > 0 ? (
        <pre className={cn(PRE_CLASS, "max-h-28")}>{currentLogs.map((line) => line.text).join("\n")}</pre>
      ) : null}
    </div>
  )
}

/** The run's log up to the scrubber position. */
export function ReplayLogsPanel({ logs, frame }: { logs: ReplayLogLine[]; frame: RunReplayFrame }) {
  // The log follows the clock, not the step list: once the longest step has
  // been reached the clock reads the run's total, and so does the log, even
  // if a shorter parallel step is still dimmed in Steps.
  const atEnd = frame.elapsedMs >= frame.totalMs
  const visible = logs.filter((line) => atEnd || line.atMs === null || line.atMs <= frame.elapsedMs)
  if (visible.length === 0) {
    return <p data-testid="flow-replay-logs" className="py-2 text-xs text-muted-foreground">No log lines up to this point.</p>
  }
  return (
    <ol data-testid="flow-replay-logs" className="font-mono text-[11.5px] leading-5">
      {visible.map((line) => (
        <li key={line.id} className={cn("flex gap-3", line.tone === "error" ? "text-[var(--flows-tone-danger-text)]" : line.tone === "ok" ? "text-[var(--flows-tone-success-text)]" : "text-muted-foreground")}>
          <span className="shrink-0 text-muted-foreground/70">{formatReplayClock(line.atMs)}</span>
          <span className="min-w-0 break-words whitespace-pre-wrap">{line.text}</span>
        </li>
      ))}
    </ol>
  )
}

/** What one step produced: its error, its recorded output, and where the run's work landed. */
export function ReplayOutputPanel({ step, run }: { step: RunReplayStep | null; run: FlowRunRecord | null }) {
  const output = formatJson(step?.output ?? null)
  const target = resolveReviewedTargetLink(run)
  return (
    <div data-testid="flow-replay-output" className="flex flex-col gap-2 text-xs">
      {step ? (
        <div className="flex items-center gap-2 text-foreground">
          <RunStatusIcon state={runStatusIconState(step.status)} />
          {STEP_KICKERS[step.nodeType] ?? "Node"} · {step.label}
          <span className="text-muted-foreground">· {step.status}</span>
        </div>
      ) : null}
      {step?.error ? <pre className={cn(PRE_CLASS, "text-[var(--flows-tone-danger-text)]")}>{step.error}</pre> : null}
      {output ? <pre className={cn(PRE_CLASS, "max-h-32")}>{output}</pre> : null}
      {!step?.error && !output ? <p className="text-muted-foreground">{step ? "This step recorded no output." : "Pick a step to see its output."}</p> : null}
      {target ? (
        <a href={target.href} target="_blank" rel="noreferrer" className="font-mono text-foreground underline-offset-2 hover:underline">
          {target.label} ↗
        </a>
      ) : null}
    </div>
  )
}
