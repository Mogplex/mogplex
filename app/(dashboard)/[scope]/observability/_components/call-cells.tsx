"use client"

import { GitPullRequest } from "iconoir-react"
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { resolveGithubObservabilityLink } from "@/lib/observability/github-links"
import { CALL_TYPE_LABELS, formatTokens, hasAnyTokenValue } from "@/lib/observability/formatters"
import { formatTokensCompact } from "@/lib/observability/observe-format"
import type { AiCall } from "@/lib/types"

const CALL_ICONS: Record<string, StatusIconState> = {
  streaming: "run",
  pending: "queued",
  success: "done",
  failed: "fail",
  cancelled: "paused",
}

/** The call's status as a glyph, named for assistive technology. */
export function CallStatusIcon({ call }: { call: AiCall }) {
  return <StatusIcon state={CALL_ICONS[call.status] ?? "warn"} label={call.status === "streaming" ? "Live" : call.status} />
}

/** Model short name over the call type. */
export function CallWho({ call }: { call: AiCall }) {
  return (
    <>
      <span className="block truncate text-sm font-medium text-[var(--text-1)]">{call.model.split("/").pop() ?? call.model}</span>
      <span className="block truncate text-xs text-[var(--text-3)]">{CALL_TYPE_LABELS[call.type] ?? call.type}</span>
    </>
  )
}

/** "mogplex#812" linking to the PR, or a dash. */
export function CallPr({ call, repository }: { call: AiCall; repository: string | null }) {
  const link = resolveGithubObservabilityLink({ sourceType: call.type, repoFullName: repository, metadata: call.metadata })
  if (!link || (link.kind !== "pr" && link.kind !== "pr_comment")) return <span>—</span>
  const parts = (() => {
    try { return new URL(link.href).pathname.split("/").filter(Boolean) } catch { return [] as string[] }
  })()
  const pull = parts.indexOf("pull")
  const number = pull >= 0 ? parts[pull + 1] : undefined
  if (!number) return <span>—</span>
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer" title={link.href} className="inline-flex max-w-full items-center gap-1 hover:text-[var(--text-1)]">
      <GitPullRequest className="size-3 flex-none" aria-hidden="true" />
      <span className="truncate">{parts[1] ? `${parts[1]}#${number}` : `#${number}`}</span>
    </a>
  )
}

const IO_ROWS = [
  ["input_tokens", "Fresh input"],
  ["cache_read_input_tokens", "Cached input"],
  ["cache_creation_input_tokens", "Cache write"],
  ["output_tokens", "Output"],
  ["reasoning_tokens", "Reasoning"],
] as const

/** "612K in · 4.1K out"; the full breakdown, and whether a failed call's usage is partial, is a hover away. */
export function CallIo({ call }: { call: AiCall }) {
  const rows = IO_ROWS.filter(([key]) => hasAnyTokenValue(call[key]))
  if (rows.length === 0) {
    return <span>{call.status === "failed" ? "— (failed)" : formatTokens(call.total_tokens)}</span>
  }
  const partial = call.status === "failed" && call.metadata?.failed_with_partial_usage === true
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-default truncate tabular-nums">
          {formatTokensCompact(call.input_tokens)} in · {formatTokensCompact(call.output_tokens)} out
          {partial ? <span className="sr-only"> (partial usage)</span> : null}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-[11px]">
        <div className="space-y-1 tabular-nums">
          {partial ? <div>Partial usage: the call failed after these tokens</div> : null}
          {rows.map(([key, label]) => <div key={key}>{label} · {formatTokensCompact(call[key])}</div>)}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
