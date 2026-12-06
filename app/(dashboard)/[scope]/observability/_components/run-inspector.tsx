"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { createPortal } from "react-dom"
import { useParams } from "next/navigation"
import { ArrowLeft, OpenNewWindow, Xmark } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusIcon } from "@/components/kit/status-icon"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { useObservabilityRunDetail } from "@/hooks/use-observability-run-detail"
import { presentWork, recordedAgentReport } from "@/lib/observability/work-presentation"
import { runStatusIcon } from "@/lib/observability/run-status-icon"
import { JobExpandedRow } from "./job-expanded-row"
import { WorkActions, type WorkAction } from "./work-actions"
import { RunProperties } from "./run-properties"
import { RunTimeline, RunUsage } from "./run-inspector-sections"

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]"

/**
 * The run detail sheet. On desktop it docks as a 400px panel at the right of
 * the pane, beside the list; below 1024 it covers the screen, with a back
 * arrow in place of the close button. It renders into the body so it sits
 * above the shell chrome on a phone, where the covered page goes inert. The
 * panel itself takes focus when a run opens, and Escape inside it (or
 * anywhere, on a phone) closes it.
 */
/**
 * The answer to a run action. `jobId` is the run acted on; `runId` the new run
 * a requeue started. Requeue exists for flow runs only (agent runs are never
 * requeueable), so the new run opens as a flow run.
 */
export type RunActionReceipt = { message: string; jobId: string; runId?: string }

/** Whether a receipt belongs in the sheet for run `id`. */
export function receiptForRun(receipt: RunActionReceipt | null | undefined, id: string | null) {
  return Boolean(receipt && id && (receipt.jobId === id || receipt.runId === id))
}

const COVERS_PANE = "(width < 1400px)"
const subscribeCoversPane = (onChange: () => void) => {
  const query = window.matchMedia(COVERS_PANE)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** Below 1400 the sheet covers the pane (below 1024, the screen), so it acts as a modal there. */
function useCoversPane() {
  return useSyncExternalStore(subscribeCoversPane, () => window.matchMedia(COVERS_PANE).matches, () => false)
}

export function RunInspector({ id, source, busy, error: actionError, receipt, onAction, onClose }: {
  id: string; source: string; busy: boolean; error: string | null; receipt?: RunActionReceipt | null;
  onAction: (id: string, action: WorkAction) => Promise<void>; onClose: () => void;
}) {
  const { scope } = useParams<{ scope: string }>()
  const { data, error, isLoading, isValidating, refresh, connection } = useObservabilityRunDetail(id, source)
  const panel = useRef<HTMLElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => setHost(document.body), [])
  const fullScreen = useIsCompactShell()
  const coversPane = useCoversPane()
  useEffect(() => { panel.current?.focus({ preventScroll: true }) }, [id, host])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      // The dock from 1400 is not modal: Escape in the page beside it is the page's.
      const target = event.target
      const fromPage = target instanceof Node && target !== document.body && !panel.current?.contains(target)
      if (fromPage && !coversPane) return
      onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [onClose, coversPane])
  useEffect(() => {
    if (!coversPane || !host) return
    // A phone sheet covers everything; from 1024 it covers the page but leaves the sidebar usable.
    const covered = fullScreen
      ? Array.from(host.children).filter((child) => child !== panel.current)
      : Array.from(document.querySelectorAll(".observability-work"))
    return makeInert(covered)
  }, [coversPane, fullScreen, host])
  const run = error ? undefined : data?.run
  const work = run ? presentWork(run, scope) : null
  const report = run ? recordedAgentReport(run.ai_calls) : null
  const terminal = run ? ["success", "failed", "cancelled"].includes(run.status) : false
  const connectionText = connection === "disconnected"
    ? terminal ? "Updates disconnected. Showing the last saved result." : "Updates disconnected. Execution may still be running."
    : connection === "connecting" ? "Connecting to updates…" : "Connected to updates"
  if (!host) return null
  return createPortal(
    <section ref={panel} tabIndex={-1} aria-label="Run details" data-testid="observe-run-inspector" className="observe-inspector">
      <div className="observe-ins-head">
        <Button variant="ghost" size="icon-sm" className="size-11 rounded-full lg:hidden" aria-label="Back to runs" onClick={onClose}><ArrowLeft aria-hidden="true" /></Button>
        <h2 className="observe-ins-title">{work?.title ?? "Run details"}</h2>
        {work?.github && <Button asChild variant="ghost" size="icon-sm" className="size-11 rounded-full lg:size-7"><a href={work.github.href} target="_blank" rel="noopener noreferrer" aria-label={work.github.kind === "pr" ? "Open PR on GitHub" : "Open in GitHub"}><OpenNewWindow aria-hidden="true" /></a></Button>}
        <Button variant="ghost" size="icon-sm" className="hidden rounded-full lg:inline-flex" aria-label="Close" onClick={onClose}><Xmark aria-hidden="true" /></Button>
      </div>
      <div className="observe-ins-body" data-testid="observe-run-inspector-body">
        {isLoading && <div className="space-y-3" role="status" aria-label="Loading run details"><div className="h-5 w-3/4 animate-pulse rounded bg-[var(--wash)]" /><div className="h-20 animate-pulse rounded-lg bg-[var(--wash)]" /></div>}
        {error && <div className="space-y-3" role="alert"><p className="m-0 text-sm">{error instanceof Error ? error.message : "Run details could not be loaded."}</p><Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button></div>}
        {receipt && receiptForRun(receipt, id) && (
          <div role="status" data-testid="observe-run-receipt" className="flex flex-wrap items-center gap-3 rounded-lg bg-[var(--wash)] px-3 py-2 text-sm">
            <p className="m-0 flex-1">{receipt.message}</p>
            {receipt.runId && receipt.runId !== id && <Button asChild variant="secondary" size="sm"><Link href={`/${scope}/observability?view=runs&run_id=${encodeURIComponent(receipt.runId)}`}>Inspect retry run</Link></Button>}
          </div>
        )}
        {data && run && work && <>
          <div className="observe-ins-lead">
            <span className="observe-ins-status"><StatusIcon state={runStatusIcon(run.status, work.waiting)} /><span className="truncate"><span>{work.label}</span> · {run.repo.full_name ?? "Repository unavailable"}</span></span>
            {work.subtitle && work.subtitle !== work.title && <p className="observe-ins-sub">{work.subtitle}</p>}
            <p className="observe-ins-summary">{work.summary}</p>
          </div>
          <WorkActions job={run} scope={scope} busy={busy || Boolean(error) || isValidating} onAction={async (runId, action) => { await onAction(runId, action); await refresh() }} />
          {actionError && <p role="alert" className="m-0 text-sm text-destructive">{actionError}</p>}
          <RunProperties run={run} branch={work.branch} receivedAt={data.receivedAt} />
          <Tabs defaultValue="summary" className="gap-0">
            <TabsList className="app-subnav h-auto w-auto !pb-0"><TabsTrigger value="summary" className={TAB_CLASS}>Summary</TabsTrigger><TabsTrigger value="timeline" className={TAB_CLASS}>Timeline</TabsTrigger><TabsTrigger value="usage" className={TAB_CLASS}>AI usage</TabsTrigger><TabsTrigger value="diagnostics" className={TAB_CLASS}>Diagnostics</TabsTrigger></TabsList>
            <TabsContent value="summary" className="space-y-4 pt-4">
              {report && <section><div className="app-section-label"><h3 className="m-0 text-xs font-normal">Agent report</h3><span className="app-meta">not independent verification</span></div><p className="m-0 max-h-80 overflow-auto overscroll-y-contain whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-2)]">{report}</p></section>}
              <RunTimeline run={run} latestOnly />
              {run.review_findings.length > 0 && <section className="space-y-3"><h3 className="m-0 text-sm font-medium">Review findings ({run.review_findings.length})</h3>{run.review_findings.map((finding) => <div key={finding.id} className="space-y-1 border-t border-[var(--line)] pt-3"><p className="m-0 text-sm font-medium">{finding.title}</p><p className="m-0 text-sm leading-6">{finding.body}</p>{finding.path && <code className="break-all text-xs text-[var(--text-3)]">{finding.path}{finding.line ? `:${finding.line}` : ""}</code>}</div>)}</section>}
            </TabsContent>
            <TabsContent value="timeline" className="pt-4"><RunTimeline run={run} /></TabsContent>
            <TabsContent value="usage" className="pt-4"><RunUsage run={run} /></TabsContent>
            <TabsContent value="diagnostics" className="pt-2"><JobExpandedRow job={run} /></TabsContent>
          </Tabs>
        </>}
      </div>
      <div className="observe-ins-foot" role="status">
        {connection === "connected" ? <StatusIcon state="done" className="size-3" /> : null}
        <span title={data ? `Last refreshed ${new Date(data.receivedAt).toLocaleTimeString()}` : undefined}>{connectionText}{isValidating ? " · Refreshing…" : ""}</span>
        <kbd className="observe-ins-kbd">Esc</kbd>
      </div>
    </section>,
    host
  )
}

/** Marks the elements the sheet covers inert (skipping ones already inert); returns the undo. */
function makeInert(elements: Element[]) {
  const covered = elements.filter((element) => !element.hasAttribute("inert"))
  for (const element of covered) element.setAttribute("inert", "")
  return () => { for (const element of covered) element.removeAttribute("inert") }
}
