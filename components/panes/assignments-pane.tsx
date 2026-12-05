"use client"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useState } from "react"
import { MoreHoriz } from "iconoir-react"
import { mutateJson } from "@/lib/client-fetch"
import { toast } from "@/hooks/use-toast"
import { useAssignments } from "@/hooks/use-assignments"
import { getActiveTeamRequestHeaders, useActiveTeamId } from "@/components/active-scope-provider"
import { Button } from "@/components/ui/button"
import { SkeletonList } from "@/components/skeleton-list"
import { scopedHref } from "@/lib/scoped-href"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function AssignmentsEmptyState({ scope }: { scope: string }) {
  return (
    <div data-testid="assignments-empty-state" className="app-empty">
      <h2 className="app-empty-title">No assignments</h2>
      <p className="app-empty-text">
        Assignments are read-only and no new ones can be created. To run an
        agent on a repository, build an automation instead.
      </p>
      <div className="app-empty-actions">
        <Button asChild variant="secondary" size="sm">
          <Link href={scopedHref(scope, "/automations")}>Open automations</Link>
        </Button>
      </div>
    </div>
  )
}

const TONE_CLASS = {
  bad: "text-[var(--bad)]",
  warn: "text-[var(--warn)]",
  info: "text-[var(--info)]",
} as const

type Assignment = ReturnType<typeof useAssignments>["assignments"][number]

/** Counts that deserve a semantic color in the row's second line. */
function assignmentCounts(a: Assignment) {
  const counts: Array<{ text: string; tone: keyof typeof TONE_CLASS }> = []
  if (a.failed_24h) counts.push({ text: `${a.failed_24h} failed / 24h`, tone: "bad" })
  if (a.running_count) counts.push({ text: `${a.running_count} running`, tone: "info" })
  if (a.pending_count) counts.push({ text: `${a.pending_count} pending`, tone: "warn" })
  if (a.suppressed_24h) counts.push({ text: `${a.suppressed_24h} suppressed / 24h`, tone: "bad" })
  if (a.deferred_24h) counts.push({ text: `${a.deferred_24h} deferred / 24h`, tone: "warn" })
  return counts
}

/** Read-only list of legacy assignments, shown on the Automations page. */
export function AssignmentsPane() {
  const { scope } = useParams<{ scope: string }>()
  const teamId = useActiveTeamId()
  const { assignments, repos, agents, isLoading, error, mutate } = useAssignments()
  const [jobActionId, setJobActionId] = useState<string | null>(null)

  const deleteAssignment = async (id: string) => {
    try {
      await mutateJson(`/api/assignments?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: getActiveTeamRequestHeaders(undefined, teamId) })
      await mutate()
    } catch (error) {
      toast({ title: "Cannot delete assignment", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    }
  }

  const runJobAction = async (jobRunId: string, action: "repair" | "requeue" | "cancel") => {
    setJobActionId(jobRunId)
    try {
      await mutateJson(`/api/observability/jobs/${jobRunId}/${action}`, { method: "POST" })
      await mutate()
    } catch (error) {
      toast({ title: "Cannot change run", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    } finally {
      setJobActionId(null)
    }
  }

  const getName = (id: string, list: { id: string; name?: string; full_name?: string }[]) => list.find(x => x.id === id)?.name || list.find(x => x.id === id)?.full_name || id

  const jobActions = (a: Assignment) => {
    const jobId = a.last_job_run_id
    if (!jobId) return []
    const actions: Array<{ action: "repair" | "cancel" | "requeue"; label: string }> = []
    if (a.last_run_repairable) actions.push({ action: "repair", label: "Repair" })
    if (a.last_run_cancelable) actions.push({ action: "cancel", label: "Cancel" })
    if (a.last_run_requeueable) actions.push({ action: "requeue", label: "Requeue" })
    return actions.map((item) => (
      <Button
        key={item.action}
        variant="secondary"
        size="sm"
        disabled={jobActionId === jobId}
        onClick={() => void runJobAction(jobId, item.action)}
      >
        {item.label}
      </Button>
    ))
  }

  return (
    <div className="flex flex-col gap-3 pt-4">
      {/* The Automations tab row already names this section. */}
      <p className="app-page-sub max-w-[640px]">
        Read-only. Assignments ran an agent&apos;s own model with no way for the
        automation to override it; automations own the model now. Existing rows
        can be disabled and deleted here — build new work in the automations
        editor.
      </p>
      {error && (
        <p role="alert" className="text-sm text-[var(--bad)]">
          Failed to load assignments
        </p>
      )}
      <div className="flex flex-col">
        {isLoading && <SkeletonList label="Loading assignments" rowClassName="h-11 rounded-lg" />}
        {!isLoading && !error && assignments.length === 0 && <AssignmentsEmptyState scope={scope} />}
        {assignments.map(a => (
          <div key={a.id} className="app-list-row app-list-row--tall">
            <span className="app-list-row-main">
              <span className="app-list-row-title">
                {getName(a.repo_id, repos)} → {getName(a.agent_id, agents)}
                <span className="ml-1.5 font-normal text-[var(--text-3)]">{a.type || "—"}</span>
              </span>
              <span className="app-list-row-sub">
                Last run: {a.last_run_status || "never"}
                {a.last_run_started_at ? ` · ${new Date(a.last_run_started_at).toLocaleString()}` : ""}
                {assignmentCounts(a).map((count) => (
                  <span key={count.text} className={TONE_CLASS[count.tone]}>
                    {" · "}
                    {count.text}
                  </span>
                ))}
                {a.last_run_error ? (
                  <span className={TONE_CLASS.bad} title={a.last_run_error}>
                    {" · "}
                    {a.last_run_error}
                  </span>
                ) : null}
                {a.last_pressure_reason ? (
                  <span className={TONE_CLASS.warn} title={a.last_pressure_reason}>
                    {" · "}Pressure: {a.last_pressure_reason}
                  </span>
                ) : null}
              </span>
            </span>
            <span className="app-list-row-meta">
              {jobActions(a)}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Assignment actions">
                    <MoreHoriz className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36">
                  <DropdownMenuItem disabled={a.can_manage === false} variant="destructive" onSelect={() => void deleteAssignment(a.id)}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
