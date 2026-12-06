"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation"
import { useObservabilityActivity, type ActivityFilters } from "@/hooks/use-observability-activity"
import {
  useObservabilityAutomationEvents,
  useObservabilityAutomationFailures,
  useObservabilityJobs,
  useObservabilityStats,
  type AutomationEventsFilters,
  type AutomationFailuresFilters,
  type JobsFilters,
} from "@/hooks/use-observability"
import { useObservabilityAutomationEventFilters } from "@/hooks/use-observability-automation-event-filters"
import { useObservabilityAutomationFailureFilters } from "@/hooks/use-observability-automation-failure-filters"
import { useObservabilityCallFilters } from "@/hooks/use-observability-call-filters"
import { useObservabilityJobFilters } from "@/hooks/use-observability-job-filters"
import { useRepos } from "@/hooks/use-repos"
import { useSessionsStore } from "@/hooks/use-sessions"
import { getExpandedCallRowIds } from "@/lib/observability/call-expansion"
import {
  ACTIVITY_DATE_RANGE_PRESET_OPTIONS,
  buildActivityDateRangeHref,
  isCustomRangeIncomplete,
  readActivityDateRangeSelection,
  resolveActivityDateRange,
  type ActivityDateRangeSelection,
} from "@/lib/observability/activity-date-range"
import { navigateToSandboxHealth } from "@/hooks/sandbox-navigation"
import { useLegacyWorkspaceEnabled } from "@/components/legacy-workspace-provider"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { formatCount } from "@/lib/observability/observe-format"
import { formatQueueCount } from "@/lib/observability/attention"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Page, PageHead } from "@/components/kit/page-head"
import type { AiCall } from "@/lib/types"
import { ActivityDateRangeFilter } from "./_components/activity-date-range-filter"
import { ActivitySection } from "./_components/activity-section"
import { AutomationFailuresSection } from "./_components/automation-failures-section"
import {
  ObservabilitySummary,
  type PressureOutcome,
  type RunDrilldown,
} from "./_components/observability-summary"
import { NeedsAttentionPanel, useNeedsAttention } from "./_components/needs-attention-panel"
import { FailureHistoryDisclosure, FailureHistoryLink } from "./_components/failure-history"
import { LoadError } from "./_components/load-error"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { UsageAndCost, ReconciliationNotice } from "./_components/observability-usage-section"
import { readWorkView, writeWorkFilters, type WorkView } from "@/lib/observability/work-route"
import { PressureSection } from "./_components/pressure-section"
import { receiptForRun, type RunActionReceipt } from "./_components/run-inspector"
import { RunsSection } from "./_components/runs-section"
import "./observe.css"

const INITIAL_FILTERS: ActivityFilters = {
  page: 1,
  limit: 25,
  sort: "started_at",
  order: "desc",
}

type TableTab = "runs" | "failures" | "pressure" | "activity"

/** A tab's count, grouped by thousands; `deskOnly` drops it below 1024 so the four phone tabs fit. */
function TabCount({ value, deskOnly = false }: { value: number | string | undefined; deskOnly?: boolean }) {
  if (value === undefined) return null
  return <span className={deskOnly ? "app-count hidden lg:inline" : "app-count"}>{typeof value === "number" ? formatCount(value) : value}</span>
}

/** Full label on desktop, the board's short one below 1024. */
function TabLabel({ full, short }: { full: string; short: string }) {
  return <><span className="hidden lg:inline">{full}</span><span className="lg:hidden">{short}</span></>
}

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]"

function ObservabilityContent() {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { repos } = useRepos()
  const openWorkspaceSession = useSessionsStore((s) => s.openWorkspaceSession)
  const legacyWorkspace = useLegacyWorkspaceEnabled()
  const compactShell = useIsCompactShell()
  const attention = useNeedsAttention()
  const [failuresOpen, setFailuresOpen] = useState(false)
  // Set when the Usage column sends the reader to the history, so it takes focus once it mounts.
  const [failuresFocusPending, setFailuresFocusPending] = useState(false)

  const dateRangeSelection = useMemo<ActivityDateRangeSelection>(
    () => readActivityDateRangeSelection(searchParams),
    [searchParams]
  )

  const { preset: rangePreset, custom: { from: customFrom, to: customTo } } = dateRangeSelection
  const dateRange = useMemo(() => {
    const custom = { from: customFrom, to: customTo }
    if (isCustomRangeIncomplete({ preset: rangePreset, custom })) return {}
    return resolveActivityDateRange(
      rangePreset,
      custom
    )
  }, [rangePreset, customFrom, customTo])

  const { stats, error: statsError, refresh: refreshStats } = useObservabilityStats(dateRange)

  const {
    callFilters: legacyCallFilters,
    selectedCallId,
    clearSelectedCallId,
    setSelectedCallId,
  } = useObservabilityCallFilters()

  const [activityFilters, setActivityFilters] = useState<ActivityFilters>(() => ({
    ...INITIAL_FILTERS,
    repoId: legacyCallFilters.repoId,
    sandboxRecordId: legacyCallFilters.sandboxRecordId,
  }))

  const filters = useMemo<ActivityFilters>(() => ({
    ...activityFilters,
    repoId: legacyCallFilters.repoId,
    sandboxRecordId: legacyCallFilters.sandboxRecordId,
    from: dateRange.from,
    to: dateRange.to,
  }), [activityFilters, dateRange.from, dateRange.to, legacyCallFilters.repoId, legacyCallFilters.sandboxRecordId])

  const updateFilter = useCallback(
    <K extends keyof ActivityFilters>(key: K, value: ActivityFilters[K]) => {
      setActivityFilters((prev) => ({
        ...prev,
        [key]: value,
        page: key === "page" ? (value as number) : 1,
      }))
    },
    []
  )

  const { data, isLoading, error: activityError, refresh: refreshActivity } = useObservabilityActivity(filters)
  const calls = useMemo(() => data?.calls ?? [], [data?.calls])
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / filters.limit))

  // Terminal run views share the page-level date range. Pending runs are
  // current state, so their table view must remain unbounded just like the
  // pending/stale summary metrics above.
  const { jobFilters, updateJobFilter } = useObservabilityJobFilters()
  const isCurrentPendingView = jobFilters.status === "pending" || jobFilters.status === "awaiting_input" || jobFilters.status === "running"
  const jobsQuery = useMemo<JobsFilters>(() => ({
    ...jobFilters,
    from: isCurrentPendingView ? undefined : dateRange.from,
    to: isCurrentPendingView ? undefined : dateRange.to,
  }), [jobFilters, dateRange.from, dateRange.to, isCurrentPendingView])
  const { data: jobsData, isLoading: jobsLoading, error: jobsError, refresh: refreshJobs, connection: jobsConnection } = useObservabilityJobs(jobsQuery)
  const jobs = jobsData?.jobs ?? []
  const jobsTotal = jobsData?.total ?? 0
  const jobsPages = Math.max(1, Math.ceil(jobsTotal / jobFilters.limit))

  // Failures and Pressure share the page-level date range like Runs does,
  // so the summary outcomes above (failed, prevented, delayed, start failed)
  // and these tables describe the same window. Both reset to the first page
  // on a range change for the same reason as Runs.
  const { automationFailureFilters, updateAutomationFailureFilter } =
    useObservabilityAutomationFailureFilters()
  const failuresQuery = useMemo<AutomationFailuresFilters>(() => ({
    ...automationFailureFilters,
    from: dateRange.from,
    to: dateRange.to,
  }), [automationFailureFilters, dateRange.from, dateRange.to])
  const { data: failuresData, isLoading: failuresLoading, error: failuresError, refresh: refreshFailures } =
    useObservabilityAutomationFailures(failuresQuery)
  const failuresPages = Math.max(
    1,
    Math.ceil((failuresData?.total ?? 0) / automationFailureFilters.limit)
  )

  const { pressureFilters, updatePressureFilter } =
    useObservabilityAutomationEventFilters()
  const pressureQuery = useMemo<AutomationEventsFilters>(() => ({
    ...pressureFilters,
    from: dateRange.from,
    to: dateRange.to,
  }), [pressureFilters, dateRange.from, dateRange.to])
  const { data: pressureData, isLoading: pressureLoading, error: pressureError, refresh: refreshPressure } =
    useObservabilityAutomationEvents(pressureQuery)
  const pressureTotal = pressureData?.total ?? 0
  const pressurePages = Math.max(
    1,
    Math.ceil(pressureTotal / pressureFilters.limit)
  )
  // Call/sandbox/repo deep links (e.g. from Sandbox health) target the
  // Activity table, so they must land on its tab rather than the default.
  const viewToTab: Record<WorkView, TableTab> = { runs: "runs", attention: "failures", events: "pressure", usage: "activity" }
  const activeTable = viewToTab[readWorkView(new URLSearchParams(searchParams))]
  const setActiveTable = useCallback((tab: TableTab) => {
    const next = new URLSearchParams(searchParams)
    next.set("view", ({ runs: "runs", failures: "attention", pressure: "events", activity: "usage" } as const)[tab])
    router.replace(`${pathname}?${next}`, { scroll: false })
  }, [searchParams, router, pathname])
  // Focus runs as an effect because the target section only mounts after the
  // tab switch renders; the seq counter re-fires it when the tab is unchanged.
  const [tableFocusRequest, setTableFocusRequest] = useState<{
    tab: "runs" | "pressure"
    seq: number
  } | null>(null)
  useEffect(() => {
    if (!tableFocusRequest) return
    const section = document.getElementById(tableFocusRequest.tab)
    section?.scrollIntoView({ block: "start" })
    section?.focus({ preventScroll: true })
  }, [tableFocusRequest])
  const focusSection = useCallback((sectionId: "runs" | "pressure") => {
    setActiveTable(sectionId)
    setTableFocusRequest((prev) => ({ tab: sectionId, seq: (prev?.seq ?? 0) + 1 }))
  }, [setActiveTable])
  const inspectPressure = useCallback(
    (outcome: PressureOutcome) => {
      updatePressureFilter("outcome", outcome)
      focusSection("pressure")
    },
    [focusSection, updatePressureFilter]
  )
  const inspectRuns = useCallback(
    (target: RunDrilldown) => {
      const pending = target !== "failed"
      const next = writeWorkFilters(new URLSearchParams(searchParams), {
        ...jobFilters,
        status: pending ? "pending" : "failed",
        onlyRepairable: target === "repairable_pending" || undefined,
        page: 1,
      })
      next.set("view", "runs")
      router.replace(`${pathname}?${next}`, { scroll: false })
      setTableFocusRequest((prev) => ({ tab: "runs", seq: (prev?.seq ?? 0) + 1 }))
    },
    [jobFilters, pathname, router, searchParams]
  )
  const handleDateRangeChange = useCallback(
    (next: ActivityDateRangeSelection) => {
      // Reset every range-bound table in the same event so none requests a
      // stale page for the new, potentially smaller result window.
      updateFilter("page", 1)
      updateAutomationFailureFilter("page", 1)
      updatePressureFilter("page", 1)
      // Pass the scoped pathname: the builder's "/observability" default
      // depends on the proxy rescue redirect to recover the scope.
      const updated = new URLSearchParams(window.location.search)
      updated.delete("run_page")
      router.replace(buildActivityDateRangeHref(updated, next, pathname))
    },
    [
      pathname,
      router,
      updateAutomationFailureFilter,
      updateFilter,
      updatePressureFilter,
    ]
  )
  const [jobActionId, setJobActionId] = useState<string | null>(null)
  const [jobActionError, setJobActionError] = useState<{ id: string; message: string } | null>(null)
  const [actionReceipt, setActionReceipt] = useState<RunActionReceipt | null>(null)
  // One action in flight at a time: jobActionId only disables the acting
  // row's buttons, so without this guard a second job's action could start
  // and then be re-enabled mid-flight by the first action's cleanup.
  const jobActionInFlight = useRef(false)

  const runJobAction = useCallback(async (jobId: string, action: "repair" | "requeue" | "cancel") => {
    if (jobActionInFlight.current) return
    jobActionInFlight.current = true
    setJobActionId(jobId)
    setJobActionError(null)
    setActionReceipt(null)
    try {
      const res = await fetch(`/api/observability/jobs/${jobId}/${action}`, { method: "POST" })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        setJobActionError({ id: jobId, message: body?.error ?? `Failed to ${action} job run` })
        return
      }
      const result = await res.json().catch(() => null) as { started?: boolean; suppressed?: boolean; deferred?: boolean; jobRunId?: string } | null
      const message = result?.suppressed && !result.jobRunId ? "The request was accepted, but no new run was queued. Check automation events for the reason."
        : action === "cancel" ? "Cancellation requested. The run may take time to stop."
        : result?.started ? "The runtime accepted the start request. Follow the run for its result."
        : "Request accepted. Execution has not been confirmed; check the latest run state."
      setActionReceipt({ message, jobId, runId: typeof result?.jobRunId === "string" ? result.jobRunId : undefined })
      await refreshJobs()
    } catch (error) {
      console.error(`Failed to ${action} job run`, error)
      setJobActionError({ id: jobId, message: `Failed to ${action} job run` })
    } finally {
      jobActionInFlight.current = false
      setJobActionId(null)
    }
  }, [refreshJobs])

  const reposById = useMemo(
    () => new Map(repos.map((r) => [r.id, r])),
    [repos]
  )

  const expandedCallRowIds = useMemo(
    () => getExpandedCallRowIds(calls, {
      callId: selectedCallId,
      sandboxRecordId: filters.sandboxRecordId,
    }),
    [calls, filters.sandboxRecordId, selectedCallId]
  )

  const handleExpandedRowToggle = useCallback((call: AiCall, expanded: boolean) => {
    if (expanded) {
      setSelectedCallId(call.id)
    } else {
      clearSelectedCallId()
    }
  }, [clearSelectedCallId, setSelectedCallId])

  const handleOpenSandboxHealth = useCallback((call: AiCall) => {
    if (!call.sandbox_context) return
    navigateToSandboxHealth({
      scope,
      repoId: call.repo_id,
      sandboxRecordId: call.sandbox_context.sandbox_record_id,
      repos,
      openWorkspaceSession,
      router,
      legacyWorkspace,
    })
  }, [legacyWorkspace, openWorkspaceSession, repos, router, scope])

  const canOpenSandboxHealth = useCallback((call: AiCall) => {
    return Boolean(
      call.sandbox_context &&
      call.repo_id &&
      repos.some((r) => r.id === call.repo_id)
    )
  }, [repos])

  const rangeLabel = ACTIVITY_DATE_RANGE_PRESET_OPTIONS.find((option) => option.value === dateRangeSelection.preset)?.label ?? "Selected dates"
  const dateRangeFilter = <ActivityDateRangeFilter selection={dateRangeSelection} onChange={handleDateRangeChange} />

  // On desktop an open run docks the inspector at the pane's right edge; the
  // page makes room for it rather than narrowing the list's columns.
  const inspectorDocked = activeTable === "runs" && searchParams.has("run_id") && !compactShell

  return (
    <Page className={inspectorDocked ? "observability-work observe-page--docked" : "observability-work"} data-testid="observe-page">
      <Tabs
        value={activeTable}
        onValueChange={(value) => setActiveTable(value as TableTab)}
        className="gap-0"
      >
      <PageHead
        title="Observe"
        description="Follow the work, understand the outcome, and decide what happens next."
        actions={compactShell ? undefined : dateRangeFilter}
      >
        <TabsList aria-label="Observe views" className="app-subnav observe-tabs h-auto w-auto">
          <TabsTrigger value="runs" className={TAB_CLASS}>
            Runs <TabCount value={jobsData?.total} deskOnly />
          </TabsTrigger>
          <TabsTrigger value="failures" className={TAB_CLASS}>
            <TabLabel full="Needs attention" short="Attention" /> <TabCount value={attention.open && formatQueueCount(attention.open)} />
          </TabsTrigger>
          <TabsTrigger value="pressure" className={TAB_CLASS}>
            <TabLabel full="Automation events" short="Events" /> <TabCount value={pressureData?.total} />
          </TabsTrigger>
          <TabsTrigger value="activity" className={TAB_CLASS}>
            Usage <TabCount value={data?.total} deskOnly />
          </TabsTrigger>
        </TabsList>
      </PageHead>

      {/* The sheet of the run acted on (or of the run it started) carries the receipt; anywhere else it shows here. */}
      {actionReceipt && !(activeTable === "runs" && receiptForRun(actionReceipt, searchParams.get("run_id"))) && <div role="status" className="app-panel mt-4 flex flex-wrap items-center gap-3 !py-3 text-sm"><p className="m-0">{actionReceipt.message}</p>{actionReceipt.runId && <Button asChild variant="secondary" size="sm"><Link href={`/${scope}/observability?view=runs&run_id=${encodeURIComponent(actionReceipt.runId)}`}>Inspect retry run</Link></Button>}</div>}

        <TabsContent value="runs" className="pt-2">
          {statsError ? <LoadError subject="Automation health" onRetry={() => void refreshStats()} /> : <ObservabilitySummary
            summary={stats?.summary}
            onInspectPressure={inspectPressure}
            onInspectRuns={inspectRuns}
          />}
          <RunsSection
            jobs={jobs}
            jobsLoading={jobsLoading}
            jobsTotal={jobsTotal}
            jobsPages={jobsPages}
            jobFilters={jobFilters}
            isCurrentPendingView={isCurrentPendingView}
            connection={jobsConnection}
            phoneRange={compactShell ? dateRangeFilter : undefined}
            jobActionId={jobActionId}
            jobActionError={jobActionError?.id === searchParams.get("run_id") ? jobActionError.message : null}
            jobActionReceipt={actionReceipt}
            loadError={jobsError}
            onRefresh={() => void refreshJobs()}
            onUpdateJobFilter={updateJobFilter}
            onRunJobAction={runJobAction}
          />
        </TabsContent>

        <TabsContent value="failures" className="pt-3">
          <NeedsAttentionPanel state={attention} failureHistory={
            <FailureHistoryDisclosure total={failuresData?.total} open={failuresOpen} onOpenChange={setFailuresOpen} focusOnMount={failuresFocusPending} onFocused={() => setFailuresFocusPending(false)}>
              {failuresError ? <LoadError subject="Failure history" onRetry={() => void refreshFailures()} /> : <AutomationFailuresSection
                data={failuresData}
                isLoading={failuresLoading}
                filters={automationFailureFilters}
                pages={failuresPages}
                onUpdateFilter={updateAutomationFailureFilter}
              />}
            </FailureHistoryDisclosure>
          } />
        </TabsContent>

        <TabsContent value="pressure">
          {pressureError ? <LoadError subject="Automation events" onRetry={() => void refreshPressure()} /> : <PressureSection
            pressureEvents={pressureData?.events ?? []}
            pressureLoading={pressureLoading}
            pressureTotal={pressureTotal}
            pressurePages={pressurePages}
            pressureFilters={pressureFilters}
            onUpdatePressureFilter={updatePressureFilter}
          />}
        </TabsContent>

        <TabsContent value="activity" className="observe-usage pt-3">
          <div className="min-w-0 space-y-4">
          {stats?.summary && <div><UsageAndCost summary={stats.summary} rangeLabel={rangeLabel} rangeControl={compactShell ? dateRangeFilter : undefined} /><ReconciliationNotice pending={stats.summary.reconciliation_pending} /></div>}
          {activityError ? <LoadError subject="AI activity" onRetry={() => void refreshActivity()} /> : <ActivitySection
            calls={calls}
            isLoading={isLoading}
            total={total}
            pages={pages}
            filters={filters}
            reposById={reposById}
            expandedCallRowIds={expandedCallRowIds ?? []}
            onUpdateFilter={updateFilter}
            onExpandedRowToggle={handleExpandedRowToggle}
            onOpenSandboxHealth={handleOpenSandboxHealth}
            canOpenSandboxHealth={canOpenSandboxHealth}
          />}
          </div>
          {/* Needs attention rides beside the calls from 1280; below that it is the Attention tab's alone. */}
          <NeedsAttentionPanel state={attention} className="observe-usage-side" failureHistory={
            <FailureHistoryLink total={failuresData?.total} onOpen={() => { setFailuresOpen(true); setFailuresFocusPending(true); setActiveTable("failures") }} />
          } />
        </TabsContent>
      </Tabs>
    </Page>
  )
}

export default function ObservabilityPage() {
  return (
    <Suspense fallback={<Page className="observability-work"><p className="app-meta">Loading…</p></Page>}>
      <ObservabilityContent />
    </Suspense>
  )
}
