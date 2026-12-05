"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useObservabilityJobs } from "@/hooks/use-observability"
import { Button } from "@/components/ui/button"
import { ListRow } from "@/components/kit/list-row"
import { Panel, PanelBody, PanelHead } from "@/components/kit/panel"
import { presentWork } from "@/lib/observability/work-presentation"
import { countLabel } from "./observability-attention-section"

export function AttentionRuns({ status = "pending" }: { status?: "pending" | "awaiting_input" }) {
  const { scope } = useParams<{ scope: string }>()
  const { data, error, isLoading, refresh } = useObservabilityJobs({
    page: 1, limit: 25, sort: "created_at", order: "asc", status,
  })
  const needsInput = status === "awaiting_input"
  return (
    <Panel flush data-testid={needsInput ? "observe-agent-requests" : "observe-waiting"}>
      <PanelHead meta={data ? countLabel(data.total, needsInput ? "request" : "waiting run") : undefined}>
        <h2 className="m-0 text-sm font-medium">{needsInput ? "Agent requests" : "Waiting to start"}</h2>
      </PanelHead>
      <PanelBody>
        <p className="app-meta m-0 px-3 pt-2 pb-1">
          {needsInput ? "Agent runs waiting for your input across all dates." : "Current pending work across all dates. Waiting does not always mean something is wrong."}
        </p>
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
            Waiting work could not be loaded.
            <Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button>
          </div>
        ) : isLoading ? (
          <p role="status" className="m-0 px-3 py-2 text-sm text-[var(--text-3)]">Loading waiting work…</p>
        ) : !data?.jobs.length ? (
          <p className="m-0 px-3 pt-1 pb-3 text-sm text-[var(--text-3)]">{needsInput ? "No agent runs are waiting for input." : "No runs are waiting to start."}</p>
        ) : (
          data.jobs.map((job) => (
            <ListRow
              key={job.id}
              tall
              title={presentWork(job, scope).title}
              description={`${job.repo.full_name} · ${needsInput ? "Needs your input" : job.repairable ? "Recovery available" : "Waiting to start"}`}
              meta={
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/${scope}/observability?view=runs&run_id=${job.id}&run_kind=${job.source_kind}`}>Inspect run</Link>
                </Button>
              }
            />
          ))
        )}
        {data && data.total > data.jobs.length && (
          <Link className="app-meta block px-3 py-2 underline underline-offset-4 hover:text-[var(--text-1)]" href={`/${scope}/observability?view=runs&run_status=${status}`}>
            View all {data.total} waiting runs
          </Link>
        )}
      </PanelBody>
    </Panel>
  )
}
