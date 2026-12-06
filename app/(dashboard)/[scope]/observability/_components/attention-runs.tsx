"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { StatusIcon } from "@/components/kit/status-icon"
import { Button } from "@/components/ui/button"
import { useObservabilityJobs } from "@/hooks/use-observability"
import { presentWork } from "@/lib/observability/work-presentation"

export type AttentionStatus = "pending" | "awaiting_input"

/** The oldest 25 runs in one waiting state, across all dates; Needs attention keeps them live. */
export function useAttentionRuns(status: AttentionStatus) {
  return useObservabilityJobs({ page: 1, limit: 25, sort: "created_at", order: "asc", status }, { live: false })
}

export type AttentionRunsState = ReturnType<typeof useAttentionRuns>

/**
 * Agent requests (warn glyph, "Needs your input") or runs waiting to start
 * (queued glyph): one row per run with a ghost Inspect into the Runs tab.
 */
export function AttentionRunList({ status, state }: { status: AttentionStatus; state: AttentionRunsState }) {
  const { scope } = useParams<{ scope: string }>()
  const { data, error, isLoading, refresh } = state
  const needsInput = status === "awaiting_input"
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-1 text-sm">
        Waiting work could not be loaded.
        <Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button>
      </div>
    )
  }
  if (isLoading) return <p role="status" className="app-meta m-0 py-1">Loading waiting work…</p>
  if (!data?.jobs.length) {
    return <p className="m-0 py-1 text-sm text-[var(--text-3)]">{needsInput ? "No agent runs are waiting for your input." : "No runs are waiting to start."}</p>
  }
  return (
    <div data-testid={needsInput ? "observe-agent-requests" : "observe-waiting"}>
      {data.jobs.map((job) => {
        const reason = needsInput ? "Needs your input" : job.repairable ? "Recovery available" : "Waiting to start"
        return (
          <div key={job.id} className="flex min-h-11 items-center gap-2.5 py-1">
            <StatusIcon state={needsInput ? "warn" : "queued"} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-[var(--text-1)]">{presentWork(job, scope).title}</div>
              <div className="app-meta truncate">{job.repo.full_name} · {reason}</div>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/${scope}/observability?view=runs&run_id=${job.id}&run_kind=${job.source_kind}`} aria-label={`Inspect ${presentWork(job, scope).title}`}>Inspect</Link>
            </Button>
          </div>
        )
      })}
      {data.total > data.jobs.length && (
        <Link className="app-meta block py-1 underline underline-offset-4 hover:text-[var(--text-1)]" href={`/${scope}/observability?view=runs&run_status=${status}`}>
          View all {data.total} {needsInput ? "requests" : "waiting runs"}
        </Link>
      )}
    </div>
  )
}
