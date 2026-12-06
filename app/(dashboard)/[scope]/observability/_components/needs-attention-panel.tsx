"use client"

import { useId, type ReactNode } from "react"
import { Panel, PanelHead } from "@/components/kit/panel"
import { formatCount } from "@/lib/observability/observe-format"
import { attentionOpenCount } from "@/lib/observability/attention"
import { AttentionRunList, useAttentionRuns } from "./attention-runs"
import { PendingApprovals, usePendingApprovals } from "./pending-approvals-section"

/** The three queues behind Needs attention, loaded once for the tab and the Usage column. */
export function useNeedsAttention() {
  const approvals = usePendingApprovals()
  const requests = useAttentionRuns("awaiting_input")
  const waiting = useAttentionRuns("pending")
  const open = attentionOpenCount({
    approvals: approvals.data?.approvals.length,
    requests: requests.data?.total,
    waiting: waiting.data?.total,
  })
  return { approvals, requests, waiting, open }
}

export type NeedsAttentionState = ReturnType<typeof useNeedsAttention>

function Queue({ label, count, children }: { label: string; count: number | undefined; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 px-4 py-3">
      <div className="flex items-baseline gap-2">
        <h3 id={id} className="m-0 text-sm font-normal text-[var(--text-3)]">{label}</h3>
        {count !== undefined && <span className="ml-auto text-sm text-[var(--text-3)] tabular-nums">{formatCount(count)}</span>}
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
  const { approvals, requests, waiting, open } = state
  return (
    <Panel flush className={className} data-testid="observe-needs-attention">
      <PanelHead meta={open === undefined ? undefined : `${formatCount(open)} open`}>
        <h2 className="m-0 text-sm font-medium">Needs attention</h2>
      </PanelHead>
      <div className="divide-y divide-[var(--line)]">
        <Queue label="Pending approvals" count={approvals.data?.approvals.length}>
          <PendingApprovals state={approvals} />
        </Queue>
        <Queue label="Agent requests" count={requests.data?.total}>
          <AttentionRunList status="awaiting_input" state={requests} />
        </Queue>
        <Queue label="Waiting to start" count={waiting.data?.total}>
          <AttentionRunList status="pending" state={waiting} />
        </Queue>
        {failureHistory}
      </div>
    </Panel>
  )
}
