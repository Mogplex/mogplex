"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { formatRunClock, formatRunCost, runDurationMs } from "@/lib/flows/node-presentation"
import { flowRunStatusLabel, formatDuration } from "@/lib/flows/run-presentation"
import { getRunInvocation } from "@/lib/flows/run-presentation-invocation"
import { formatTokenCount, replayNodeUsage, type RunReplayStep } from "@/lib/flows/run-replay"
import { buildSandboxObservabilityHref } from "@/lib/sandbox/navigation"
import type { FlowRunAiCallDetail, FlowRunRecord } from "@/lib/types"
import { RETRY_TITLE } from "./run-replay-banner"

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="shrink-0">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  )
}

function statusTone(status: string) {
  if (status.startsWith("success")) return "text-[var(--flows-tone-success-text)]"
  if (status.startsWith("failed")) return "text-[var(--flows-tone-danger-text)]"
  return "text-foreground"
}

function branchOf(run: FlowRunRecord, workingBranch: string | null) {
  const assigned = run.metadata?.task_working_branch
  return workingBranch ?? (typeof assigned === "string" && assigned.trim() ? assigned : null)
}

function branchHref(repoFullName: string | null | undefined, branch: string) {
  if (!repoFullName || !/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) return null
  return `https://github.com/${repoFullName}/tree/${branch.split("/").map(encodeURIComponent).join("/")}`
}

export type InspectorThisRunProps = {
  run: FlowRunRecord
  /** The run's model calls; null until its detail has loaded. */
  aiCalls: FlowRunAiCallDetail[] | null
  /** The selected node; null shows the run as a whole. */
  nodeId: string | null
  step: RunReplayStep | null
  scope: string | undefined
  canRetry: boolean
  retrying: boolean
  onRetry: () => void
}

/**
 * The inspector's This run tab: how the selected node (or the whole run) went
 * in the replayed run, what it used, where it ran, and its last tool calls.
 */
export function InspectorThisRun({ run, aiCalls, nodeId, step, scope, canRetry, retrying, onRetry }: InspectorThisRunProps) {
  const detail = { ...run, ai_calls: aiCalls ?? [] }
  const usage = replayNodeUsage(detail, nodeId)
  const invocation = getRunInvocation(detail, scope)
  const status = nodeId
    ? step
      ? [step.status, step.exitCode === null ? null : `exit ${step.exitCode}`].filter(Boolean).join(" · ")
      : "not reached"
    : flowRunStatusLabel(run)
  const duration = nodeId ? formatRunClock(step?.durationMs) : formatRunClock(runDurationMs(run))
  const inputTokens = formatTokenCount(nodeId ? usage.inputTokens : run.input_tokens)
  const outputTokens = formatTokenCount(nodeId ? usage.outputTokens : run.output_tokens)
  const cost = formatRunCost(nodeId ? usage.costUsd : run.cost_usd)
  const sandboxHref =
    nodeId && usage.sandboxRecordId && run.repo?.id && scope
      ? buildSandboxObservabilityHref({ scope, repoId: run.repo.id, sandboxRecordId: usage.sandboxRecordId })
      : nodeId ? null : invocation.sandboxHref
  const branch = branchOf(run, invocation.workingBranch)
  const branchLink = branch ? branchHref(run.repo?.full_name, branch) : null

  return (
    <section data-testid="flows-inspector-this-run" className="flex min-h-full flex-col gap-3 text-xs text-muted-foreground">
      <div className="flex flex-col gap-1.5">
        <Row label="Status"><span className={statusTone(status)}>{status}</span></Row>
        <Row label="Duration"><span className="font-mono text-foreground">{duration ?? "n/a"}</span></Row>
        <Row label="Tokens">
          <span className="font-mono text-foreground">
            {inputTokens || outputTokens ? `${inputTokens ?? "0"} in · ${outputTokens ?? "0"} out` : "n/a"}
          </span>
        </Row>
        <Row label="Cost"><span className="font-mono text-foreground">{cost ?? "n/a"}</span></Row>
        <Row label="Sandbox">
          {sandboxHref ? (
            <a href={sandboxHref} className="font-mono text-foreground underline-offset-2 hover:underline">
              {usage.sandboxId ?? usage.sandboxRecordId ?? "sandbox"} ↗
            </a>
          ) : (
            <span>none</span>
          )}
        </Row>
        <Row label="Branch">
          {branch && branchLink ? (
            <a href={branchLink} target="_blank" rel="noreferrer" className="font-mono text-foreground underline-offset-2 hover:underline">
              {branch} ↗
            </a>
          ) : (
            <span className="font-mono text-foreground">{branch ?? "n/a"}</span>
          )}
        </Row>
      </div>
      <div className="mt-1 font-mono text-[10.5px] font-medium tracking-[0.12em] uppercase">Last tool calls</div>
      {usage.toolCalls.length === 0 ? (
        <p>{aiCalls ? "No tool calls recorded." : "Loading tool calls…"}</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {usage.toolCalls.map((call) => (
            <li
              key={call.key}
              data-testid="flows-inspector-tool-call"
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 font-mono text-[11.5px] text-foreground"
            >
              <span className="min-w-0 flex-1 truncate" title={call.detail ?? call.name}>
                {call.name}
                {call.detail ? <span className="text-muted-foreground"> {call.detail}</span> : null}
              </span>
              <span className="shrink-0 text-muted-foreground">{call.durationMs === null ? "" : formatDuration(call.durationMs)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex-1" />
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={!canRetry || retrying}
          title={canRetry ? RETRY_TITLE : "Only a failed run that can be requeued can be retried."}
          onClick={onRetry}
          className="inline-flex h-8 flex-1 items-center justify-center rounded-md border border-border text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          {retrying ? "Retrying…" : "Retry run"}
        </button>
        {invocation.workspaceHref ? (
          <a
            href={invocation.workspaceHref}
            className={cn("inline-flex h-8 flex-1 items-center justify-center rounded-md text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground")}
          >
            Open transcript
          </a>
        ) : null}
      </div>
    </section>
  )
}
