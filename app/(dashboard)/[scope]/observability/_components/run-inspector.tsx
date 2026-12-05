"use client"

import { useEffect, useRef } from "react"
import { useParams } from "next/navigation"
import { ArrowLeft } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useObservabilityRunDetail } from "@/hooks/use-observability-run-detail"
import { presentWork, recordedAgentReport, workDuration } from "@/lib/observability/work-presentation"
import { StatusBadge } from "@/components/observability/badges"
import { AutomationCostCell } from "@/components/observability/automation-presentation-cells"
import { JobExpandedRow } from "./job-expanded-row"
import { WorkActions, type WorkAction } from "./work-actions"
import { RunTimeline, RunUsage } from "./run-inspector-sections"

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]"

/**
 * The run detail panel beside the runs table (full width below 1280). It is
 * the one region named "Run details"; its heading takes focus when a run
 * opens so the reading order starts at the run.
 */
export function RunInspector({ id, source, busy, error: actionError, onAction, onClose }: {
  id: string; source: string; busy: boolean; error: string | null;
  onAction: (id: string, action: WorkAction) => Promise<void>; onClose: () => void;
}) {
  const { scope } = useParams<{ scope: string }>()
  const { data, error, isLoading, isValidating, refresh, connection } = useObservabilityRunDetail(id, source)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [id, isLoading])
  const run = error ? undefined : data?.run
  const work = run ? presentWork(run, scope) : null
  const report = run ? recordedAgentReport(run.ai_calls) : null
  const disconnectedMessage = run && ["success", "failed", "cancelled"].includes(run.status)
    ? "Updates disconnected. Showing the last saved result."
    : "Updates disconnected. Execution may still be running."
  return <section aria-label="Run details" data-testid="observe-run-inspector" className="app-panel app-panel--flush min-w-0 xl:sticky xl:top-4 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto xl:overscroll-y-contain">
    <div className="flex h-11 items-center gap-2 border-b border-[var(--line)] px-2">
      <Button variant="ghost" size="icon-sm" className="rounded-md" aria-label="Back to runs" onClick={onClose}><ArrowLeft aria-hidden="true" /></Button>
      <h2 ref={heading} tabIndex={-1} className="m-0 text-sm font-medium text-[var(--text-1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Run details</h2>
    </div>
    {isLoading && <div className="space-y-3 p-4" role="status" aria-label="Loading run details"><div className="h-5 w-3/4 animate-pulse rounded bg-[var(--wash)]" /><div className="h-20 animate-pulse rounded-lg bg-[var(--wash)]" /></div>}
    {error && <div className="space-y-3 p-4" role="alert"><p className="m-0 text-sm">{error instanceof Error ? error.message : "Run details could not be loaded."}</p><Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button></div>}
    {data && run && work && <>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={run.status} label={work.label} /><span className="app-meta">{run.repo.full_name ?? "Repository unavailable"}</span></div>
        <div className="space-y-1"><h3 className="m-0 break-words text-base font-medium leading-6 text-[var(--text-1)]">{work.title}</h3>{work.subtitle && work.subtitle !== work.title && <p className="m-0 text-sm text-[var(--text-3)]">{work.subtitle}</p>}<p className="m-0 max-w-prose text-sm leading-6 text-[var(--text-2)]">{work.summary}</p></div>
        <WorkActions job={run} scope={scope} busy={busy || Boolean(error) || isValidating} onAction={async (runId, action) => { await onAction(runId, action); await refresh() }} />
        {actionError && <p role="alert" className="m-0 text-sm text-destructive">{actionError}</p>}
        <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-2 border-y border-[var(--line)] py-3 text-sm sm:grid-cols-4">
          <div><dt className="app-meta">Agent</dt><dd className="m-0 truncate text-[var(--text-1)]">{run.agent.name}</dd></div>
          <div><dt className="app-meta">Cost</dt><dd className="m-0"><AutomationCostCell status={run.status} costUsd={run.cost_usd} /></dd></div>
          <div><dt className="app-meta">{run.completed_at ? "Duration" : "Elapsed at update"}</dt><dd className="m-0 tabular-nums text-[var(--text-1)]">{workDuration(run, Date.parse(data.receivedAt))}</dd></div>
          <div><dt className="app-meta">Attempts</dt><dd className="m-0 tabular-nums text-[var(--text-1)]">{run.start_attempts}</dd></div>
        </dl>
        <div className="app-meta space-y-0.5" role="status">
          <p className="m-0">{connection === "disconnected" ? disconnectedMessage : connection === "connecting" ? "Connecting to updates…" : "Connected to updates"}{isValidating ? " · Refreshing…" : ""}</p>
          <p className="m-0">Last refreshed <time dateTime={data.receivedAt}>{new Date(data.receivedAt).toLocaleTimeString()}</time></p>
        </div>
      </div>
      <Tabs defaultValue="summary" className="gap-0">
        <TabsList className="app-subnav mx-4 h-auto w-auto"><TabsTrigger value="summary" className={TAB_CLASS}>Summary</TabsTrigger><TabsTrigger value="timeline" className={TAB_CLASS}>Timeline</TabsTrigger><TabsTrigger value="usage" className={TAB_CLASS}>AI usage</TabsTrigger><TabsTrigger value="diagnostics" className={TAB_CLASS}>Diagnostics</TabsTrigger></TabsList>
        <TabsContent value="summary" className="space-y-4 p-4">
          {report && <section className="space-y-1"><h4 className="m-0 text-sm font-medium text-[var(--text-1)]">Agent report</h4><p className="app-meta m-0">The agent’s account of its work, not independent verification.</p><p className="m-0 max-h-80 overflow-auto overscroll-y-contain whitespace-pre-wrap break-words pt-1 text-sm leading-6 text-[var(--text-2)]">{report}</p></section>}
          {work.branch && <p className="m-0 text-sm">Branch <code className="break-all text-xs">{work.branch}</code></p>}
          <RunTimeline run={run} latestOnly />
          {run.review_findings.length > 0 && <section className="space-y-3"><h4 className="m-0 text-sm font-medium">Review findings ({run.review_findings.length})</h4>{run.review_findings.map((finding) => <div key={finding.id} className="space-y-1 border-t border-[var(--line)] pt-3"><p className="m-0 text-sm font-medium">{finding.title}</p><p className="m-0 text-sm leading-6">{finding.body}</p>{finding.path && <code className="break-all text-xs text-[var(--text-3)]">{finding.path}{finding.line ? `:${finding.line}` : ""}</code>}</div>)}</section>}
        </TabsContent>
        <TabsContent value="timeline" className="p-4"><RunTimeline run={run} /></TabsContent>
        <TabsContent value="usage" className="p-4"><RunUsage run={run} /></TabsContent>
        <TabsContent value="diagnostics"><JobExpandedRow job={run} /></TabsContent>
      </Tabs>
    </>}
  </section>
}
