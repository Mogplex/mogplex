"use client"

import type { ReactNode } from "react"
import { Refresh } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { formatRunClock, formatRunCost, runDurationMs } from "@/lib/flows/node-presentation"
import { flowRunStatusLabel, formatDuration } from "@/lib/flows/run-presentation"
import { getRunInvocation } from "@/lib/flows/run-presentation-invocation"
import { formatTokenCount, replayNodeUsage, type RunReplayStep } from "@/lib/flows/run-replay"
import { buildSandboxObservabilityHref } from "@/lib/sandbox/navigation"
import type { FlowRunAiCallDetail, FlowRunRecord } from "@/lib/types"
import { RETRY_TITLE } from "./run-replay-banner"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

/** One property: a text-3 label column and a text-1 value, as the board's props list. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-[var(--text-3)]">{label}</dt>
      <dd className="m-0 min-w-0 truncate text-[var(--text-1)]">{children}</dd>
    </>
  )
}

const LINK_CLASS = "font-mono text-xs underline-offset-2 hover:underline"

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

  const error = nodeId ? step?.error ?? null : null

  return (
    <section data-testid="flows-inspector-this-run" className="flex min-h-full flex-col gap-[14px] text-[13px]">
      <dl className="m-0 grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
        <Row label="Status">
          <span className="inline-flex items-center gap-1.5">
            <RunStatusIcon state={runStatusIconState(nodeId ? step?.status ?? "skipped" : run.status)} />
            {status}
          </span>
        </Row>
        <Row label="Duration"><span className="tabular-nums">{duration ?? "n/a"}</span></Row>
        <Row label="Tokens">
          <span className="tabular-nums">
            {inputTokens || outputTokens ? `${inputTokens ?? "0"} in · ${outputTokens ?? "0"} out` : "—"}
          </span>
        </Row>
        <Row label="Cost"><span className="tabular-nums">{cost ?? "—"}</span></Row>
        <Row label="Sandbox">
          {sandboxHref ? (
            <a href={sandboxHref} className={LINK_CLASS}>
              {usage.sandboxId ?? usage.sandboxRecordId ?? "sandbox"} ↗
            </a>
          ) : (
            <span className="text-[var(--text-3)]">none</span>
          )}
        </Row>
        <Row label="Branch">
          {branch && branchLink ? (
            <a href={branchLink} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              {branch} ↗
            </a>
          ) : (
            <span className="font-mono text-xs">{branch ?? "—"}</span>
          )}
        </Row>
      </dl>
      {error ? (
        <pre data-testid="flows-inspector-run-error" className="m-0 overflow-x-auto rounded-lg bg-[var(--wash)] p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-[var(--text-2)] shadow-[inset_0_0_0_1px_var(--line)]">
          {error}
        </pre>
      ) : null}
      <div>
        <div className="app-section-label">Last tool calls</div>
        {usage.toolCalls.length === 0 ? (
          <p className="m-0 text-xs text-[var(--text-3)]">{aiCalls ? "No tool calls recorded." : "Loading tool calls…"}</p>
        ) : (
          <ol className="m-0 flex list-none flex-col p-0">
            {usage.toolCalls.map((call) => (
              <li
                key={call.key}
                data-testid="flows-inspector-tool-call"
                className="flex h-9 min-w-0 items-center gap-2 rounded-lg px-2 -mx-2 hover:bg-[var(--wash)]"
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--text-1)]" title={call.detail ?? call.name}>
                  {call.name}
                  {call.detail ? <span className="text-[var(--text-3)]"> {call.detail}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-[var(--text-3)] tabular-nums">{call.durationMs === null ? "" : formatDuration(call.durationMs)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canRetry || retrying}
          title={canRetry ? RETRY_TITLE : "Only a failed run that can be requeued can be retried."}
          onClick={onRetry}
        >
          <Refresh aria-hidden />
          {retrying ? "Retrying…" : "Retry run"}
        </Button>
        {invocation.workspaceHref ? (
          <Button asChild variant="ghost" size="sm">
            <a href={invocation.workspaceHref}>Open transcript</a>
          </Button>
        ) : null}
      </div>
      <p className="m-0 text-xs text-[var(--text-3)]">Read-only while a run is replayed.</p>
    </section>
  )
}
