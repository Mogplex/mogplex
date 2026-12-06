"use client"

import { useId, useState } from "react"
import useSWR from "swr"
import { Chip } from "@/components/kit/controls"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh"
import { presentApproval } from "@/lib/observability/attention"
import {
  fetchPendingApprovals,
  PENDING_APPROVALS_KEY,
  type PendingApproval,
} from "@/lib/flows/approvals-client"

/** Workflow approvals waiting on the viewer, kept live by the realtime feed. */
export function usePendingApprovals() {
  const { data, mutate, error, isLoading } = useSWR(
    PENDING_APPROVALS_KEY,
    fetchPendingApprovals,
    { shouldRetryOnError: false }
  )
  useRealtimeRouteRefresh({ channelName: "observability-approvals", specs: [{ table: "flow_waits", filter: "user_id=eq.$USER_ID" }, { table: "job_runs" }], onInvalidate: mutate })
  return { data, error, isLoading, refresh: mutate }
}

export type PendingApprovalsState = ReturnType<typeof usePendingApprovals>

/**
 * One request as the board draws it: the mono tool chip, a bold title, the
 * repository and deadline, a full-width note, then Deny and Approve.
 */
function ApprovalCard({ approval, onResolved }: { approval: PendingApproval; onResolved: () => void }) {
  const [note, setNote] = useState("")
  const noteId = useId()
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showInput, setShowInput] = useState(false)
  const card = presentApproval(approval)

  const resolve = async (decision: "approve" | "deny") => {
    setSubmitting(decision)
    setError(null)
    try {
      const res = await fetch(`/api/flows/approvals/${approval.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: note.trim() || undefined }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error ?? "Failed to send the decision")
      }
      onResolved()
    } catch (resolveError) {
      setError(resolveError instanceof Error ? resolveError.message : "Failed to send the decision")
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <div className="flex flex-col gap-2 py-2" data-testid="observe-approval">
      <div><Chip className="font-mono">{card.chip}</Chip></div>
      <div className="text-sm font-medium text-[var(--text-1)]">{card.title}</div>
      <div className="app-meta">{card.meta}</div>
      {card.toolInput !== null && (
        <>
          <button type="button" className="self-start text-xs text-[var(--text-3)] hover:text-[var(--text-1)]" onClick={() => setShowInput((value) => !value)}>
            {showInput ? "Hide tool input" : "Show tool input"}
          </button>
          {showInput && (
            <pre className="max-h-48 overflow-auto rounded-md bg-[var(--wash)] px-3 py-2 font-mono text-xs whitespace-pre-wrap break-all">{card.toolInput}</pre>
          )}
        </>
      )}
      <label htmlFor={noteId} className="sr-only">Decision note</label>
      <Textarea
        id={noteId}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={card.toolInput !== null ? "Optional note to the agent" : "Optional decision note"}
        maxLength={2000}
        rows={1}
        className="min-h-9 w-full resize-none"
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" disabled={submitting !== null} onClick={() => resolve("deny")}>
          {submitting === "deny" ? "Denying…" : "Deny"}
        </Button>
        <Button size="sm" disabled={submitting !== null} onClick={() => resolve("approve")}>
          {submitting === "approve" ? "Approving…" : "Approve"}
        </Button>
      </div>
      {error && <p role="alert" className="m-0 text-xs text-[var(--bad)]">{error}</p>}
    </div>
  )
}

/** The approvals queue inside the Needs attention panel, oldest first. */
export function PendingApprovals({ state }: { state: PendingApprovalsState }) {
  const { data, error, isLoading, refresh } = state
  const approvals = data?.approvals ?? []
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-1 text-sm">
        Approval requests could not be loaded.
        <Button variant="secondary" size="sm" onClick={() => void refresh()}>Try again</Button>
      </div>
    )
  }
  if (isLoading) return <p role="status" className="app-meta m-0 py-1">Loading approval requests…</p>
  if (approvals.length === 0) return <p className="m-0 py-1 text-sm text-[var(--text-3)]">No approvals are waiting for your decision.</p>
  return (
    <div className="divide-y divide-[var(--line)]">
      {approvals.map((approval) => <ApprovalCard key={approval.id} approval={approval} onResolved={() => void refresh()} />)}
      {data?.hasMore && <p className="app-meta m-0 pt-2">More approvals are waiting; resolving these shows the rest.</p>}
    </div>
  )
}
