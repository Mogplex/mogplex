"use client"

import { Refresh, Xmark } from "iconoir-react"
import { cn } from "@/lib/utils"
import { flowRunStatusLabel } from "@/lib/flows/run-presentation"
import type { FlowRunRecord } from "@/lib/types"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

const BANNER_TOOL_CLASS =
  "inline-flex h-[26px] shrink-0 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"

export const RETRY_TITLE =
  "Runs the automation again from its trigger, on the same version. Resuming from a single node is not supported yet."

/** Runs have no sequence number; a short id is what people can quote. */
export function shortRunId(runId: string) {
  return runId.length > 12 ? runId.slice(0, 8) : runId
}

export function runClockTime(run: Pick<FlowRunRecord, "started_at" | "created_at">) {
  return new Date(run.started_at || run.created_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function replayStatusDotClass(status: string) {
  if (status === "failed") return "bg-[var(--flows-tone-danger)]"
  if (status === "success") return "bg-[var(--flows-tone-success)]"
  if (status === "running" || status === "pending" || status === "waiting") return "bg-[var(--accent-amber)]"
  return "bg-muted-foreground"
}

export type RunReplayBannerProps = {
  run: FlowRunRecord | null
  /** The node the run failed in, or the node it is running now. */
  stepLabel: string | null
  loadError: string | null
  sandboxHref: string | null
  canRetry: boolean
  retrying: boolean
  onRetry: () => void
  onOpenDetails: () => void
  onExit: () => void
  /**
   * Phone: a static 44px bar over the node list. The title opens the run's
   * details; Canvas in the header (or Esc) leaves the replay.
   */
  phone?: boolean
}

function describe(run: FlowRunRecord, stepLabel: string | null) {
  const status = flowRunStatusLabel(run)
  if (status === "failed") return stepLabel ? <>failed at <b className="font-semibold">{stepLabel}</b></> : "failed"
  if (status === "running" && stepLabel) return <>running <b className="font-semibold">{stepLabel}</b></>
  return status === "success" ? "succeeded" : status
}

/**
 * The bar over a replayed canvas: which run this is and how it ended, with
 * what can be done about it, and the way back to the editor.
 */
export function RunReplayBanner(props: RunReplayBannerProps) {
  const { run } = props
  if (props.phone) return <PhoneReplayBanner {...props} />
  return (
    <div
      role="region"
      aria-label="Run replay"
      data-testid="flow-replay-banner"
      className="absolute top-3 left-1/2 z-10 flex h-[34px] max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2.5 rounded-md border border-border bg-card py-0 pr-1.5 pl-3 text-[12.5px] whitespace-nowrap text-foreground shadow-sm"
    >
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", replayStatusDotClass(run ? flowRunStatusLabel(run) : ""))} />
      <span className="min-w-0 truncate">
        {run ? (
          <>
            Replaying run <span className="font-mono">#{shortRunId(run.id)}</span> · {describe(run, props.stepLabel)} · {runClockTime(run)}
          </>
        ) : props.loadError ? (
          props.loadError
        ) : (
          "Loading run…"
        )}
      </span>
      <span aria-hidden className="text-border">|</span>
      <span title={props.canRetry ? RETRY_TITLE : "Only a failed run that can be requeued can be retried."}>
        <button type="button" disabled={!props.canRetry || props.retrying} onClick={props.onRetry} className={BANNER_TOOL_CLASS}>
          {props.retrying ? "Retrying…" : "Retry run"}
        </button>
      </span>
      {props.sandboxHref ? (
        <a href={props.sandboxHref} className={BANNER_TOOL_CLASS}>
          Open sandbox ↗
        </a>
      ) : (
        <span title="This run did not record a sandbox.">
          <button type="button" disabled className={BANNER_TOOL_CLASS}>
            Open sandbox ↗
          </button>
        </span>
      )}
      <button type="button" data-testid="flow-replay-details" disabled={!run} onClick={props.onOpenDetails} className={BANNER_TOOL_CLASS}>
        Details
      </button>
      <button type="button" data-testid="flow-replay-exit" onClick={props.onExit} aria-label="Exit replay" title="Exit replay (Esc)" className={cn(BANNER_TOOL_CLASS, "w-[26px] justify-center px-0")}>
        <Xmark aria-hidden className="size-4" />
      </button>
    </div>
  )
}

function PhoneReplayBanner(props: RunReplayBannerProps) {
  const { run } = props
  const status = run ? flowRunStatusLabel(run) : ""
  return (
    <div
      role="region"
      aria-label="Run replay"
      data-testid="flow-replay-banner"
      data-variant="phone"
      className={cn(
        "flex h-11 w-full flex-none items-center gap-2 border-b border-[var(--line)] pr-2 pl-4 font-sans text-[13px] whitespace-nowrap text-[var(--text-2)]",
        status === "failed" ? "bg-[var(--bad-bg)]" : "bg-[var(--app-main)]",
      )}
    >
      <RunStatusIcon state={runStatusIconState(status)} className="size-4" />
      <button
        type="button"
        data-testid="flow-replay-details"
        disabled={!run}
        onClick={props.onOpenDetails}
        title="Run details"
        className="min-w-0 flex-1 truncate text-left"
      >
        {run ? (
          <>
            Replaying run <span className="font-mono text-[12px]">#{shortRunId(run.id)}</span> · {describe(run, props.stepLabel)}
          </>
        ) : (
          (props.loadError ?? "Loading run…")
        )}
      </button>
      <button
        type="button"
        disabled={!props.canRetry || props.retrying}
        onClick={props.onRetry}
        title={props.canRetry ? RETRY_TITLE : "Only a failed run that can be requeued can be retried."}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)] disabled:opacity-40"
      >
        <Refresh aria-hidden className="size-3.5" />
        {props.retrying ? "Retrying…" : "Retry run"}
      </button>
    </div>
  )
}
