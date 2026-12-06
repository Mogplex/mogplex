"use client"

import { useId, type ReactNode } from "react"
import { Panel, PanelHead } from "@/components/kit/panel"
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh"
import { attentionOpenCount, formatQueueCount, queueCount } from "@/lib/observability/attention"
import { ATTENTION_REALTIME_SPECS } from "@/lib/observability/realtime-specs"
import { AttentionRunList, useAttentionRuns } from "./attention-runs"
import { PendingApprovals, usePendingApprovals } from "./pending-approvals-section"

/** The three queues behind Needs attention, loaded once for the tab and the Usage column. */
export function useNeedsAttention() {
  const approvals = usePendingApprovals()
  const requests = useAttentionRuns("awaiting_input")
  const waiting = useAttentionRuns("pending")
  // One stream for all three queues: a wait or run change refetches each of them.
  useRealtimeRouteRefresh({
    channelName: "observability-attention",
    specs: ATTENTION_REALTIME_SPECS,
    onInvalidate: () => Promise.all([approvals.refresh(), requests.refresh(), waiting.refresh()]),
  })
  const approvalsCount = queueCount(approvals, (data) => ({ total: data.approvals.length, more: data.hasMore === true }))
  const requestsCount = queueCount(requests, (data) => ({ total: data.total, more: false }))
  const waitingCount = queueCount(waiting, (data) => ({ total: data.total, more: false }))
  const open = attentionOpenCount([
    { settled: approvals.data !== undefined || approvals.error !== undefined, failed: approvals.error !== undefined, ...(approvalsCount ?? { total: 0 }) },
    { settled: requests.data !== undefined || requests.error !== undefined, failed: requests.error !== undefined, total: requestsCount?.total ?? 0 },
    { settled: waiting.data !== undefined || waiting.error !== undefined, failed: waiting.error !== undefined, total: waitingCount?.total ?? 0 },
  ])
  return { approvals, requests, waiting, open, counts: { approvals: approvalsCount, requests: requestsCount, waiting: waitingCount } }
}

export type NeedsAttentionState = ReturnType<typeof useNeedsAttention>

function Queue({ label, count, children }: { label: string; count: { total: number; more: boolean } | undefined; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 px-4 py-3">
      <div className="flex items-baseline gap-2">
        <h3 id={id} className="m-0 text-sm font-normal text-[var(--text-3)]">{label}</h3>
        {count !== undefined && <span className="ml-auto text-sm text-[var(--text-3)] tabular-nums">{formatQueueCount(count)}</span>}
      </div>
      {children}
    </section>
  )
}

/**
 * Needs attention as one panel: pending approvals, agent requests, runs
 * waiting to start, then failure history at the foot. The Usage tab shows it
 * as a 340px side column; the Attention tab shows it full width.
 */
export function NeedsAttentionPanel({ state, failureHistory, className }: {
  state: NeedsAttentionState
  /** The foot row: a disclosure on the Attention tab, a link to it beside Usage. */
  failureHistory: ReactNode
  className?: string
}) {
  const { approvals, requests, waiting, open, counts } = state
  return (
    <Panel flush className={className} data-testid="observe-needs-attention">
      <PanelHead meta={open === undefined ? undefined : `${formatQueueCount(open)} open`}>
        <h2 className="m-0 text-sm font-medium">Needs attention</h2>
      </PanelHead>
      <div className="divide-y divide-[var(--line)]">
        <Queue label="Pending approvals" count={counts.approvals}>
          <PendingApprovals state={approvals} />
        </Queue>
        <Queue label="Agent requests" count={counts.requests}>
          <AttentionRunList status="awaiting_input" state={requests} />
        </Queue>
        <Queue label="Waiting to start" count={counts.waiting}>
          <AttentionRunList status="pending" state={waiting} />
        </Queue>
        {failureHistory}
      </div>
    </Panel>
  )
}
