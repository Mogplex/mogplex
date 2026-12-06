"use client"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useState } from "react"
import { MoreHoriz } from "iconoir-react"
import { mutateJson } from "@/lib/client-fetch"
import { toast } from "@/hooks/use-toast"
import { useAssignments } from "@/hooks/use-assignments"
import { getActiveTeamRequestHeaders, useActiveTeamId } from "@/components/active-scope-provider"
import { useActionDialog } from "@/components/action-dialog-provider"
import { EmptyState } from "@/components/kit/empty-state"
import { SettingsNote } from "@/components/kit/settings"
import { StatusIcon } from "@/components/kit/status-icon"
import { runOutcomeIcon } from "@/lib/flows/automation-list"
import { activityCounts, lastRunWords } from "@/lib/flows/run-words"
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
    <EmptyState
      data-testid="assignments-empty-state"
      titleTag="h2"
      title="No assignments"
      text="Assignments are read-only and no new ones can be created. To run an agent on a repository, build an automation instead."
      actions={
        <Button asChild variant="secondary" size="sm">
          <Link href={scopedHref(scope, "/automations")}>Open automations</Link>
        </Button>
      }
    />
  )
}

type Assignment = ReturnType<typeof useAssignments>["assignments"][number]

/** "cron · 4m ago · failed · 2 failed / 24h · <error>" */
function assignmentDetail(a: Assignment) {
  return [
    a.type || "—",
    lastRunWords(a.last_run_status, a.last_run_started_at),
    ...activityCounts(a),
    ...(a.last_run_error ? [a.last_run_error] : []),
    ...(a.last_pressure_reason ? [`Pressure: ${a.last_pressure_reason}`] : []),
  ].join(" · ")
}

/** Read-only list of legacy assignments, shown on the Automations page. */
export function AssignmentsPane() {
  const { scope } = useParams<{ scope: string }>()
  const teamId = useActiveTeamId()
  const { assignments, repos, agents, isLoading, error, mutate } = useAssignments()
  const [jobActionId, setJobActionId] = useState<string | null>(null)
  const { confirmAction } = useActionDialog()

  const getName = (id: string, list: { id: string; name?: string; full_name?: string }[]) => list.find(x => x.id === id)?.name || list.find(x => x.id === id)?.full_name || id

  const deleteAssignment = async (assignment: Assignment) => {
    const id = assignment.id
    const confirmed = await confirmAction({
      title: `Delete ${getName(assignment.repo_id, repos)} → ${getName(assignment.agent_id, agents)}?`,
      description: "The assignment stops running and cannot be restored. Build new work as an automation.",
      actionLabel: "Delete assignment",
    })
    if (!confirmed) return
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


  // The latest run's Repair, Cancel and Requeue live in the row's menu.
  const jobActions = (a: Assignment) => {
    const jobId = a.last_job_run_id
    if (!jobId) return []
    const actions: Array<{ action: "repair" | "cancel" | "requeue"; label: string }> = []
    if (a.last_run_repairable) actions.push({ action: "repair", label: "Repair run" })
    if (a.last_run_cancelable) actions.push({ action: "cancel", label: "Cancel run" })
    if (a.last_run_requeueable) actions.push({ action: "requeue", label: "Requeue run" })
    return actions.map((item) => (
      <DropdownMenuItem
        key={item.action}
        disabled={jobActionId === jobId}
        onSelect={() => void runJobAction(jobId, item.action)}
      >
        {item.label}
      </DropdownMenuItem>
    ))
  }

  return (
    <div className="flex flex-col gap-3 pt-4">
      <SettingsNote data-testid="assignments-read-only">
        <b>Read-only.</b> Assignments ran an agent&apos;s own model; automations own the model now. Delete old rows here and build new work as an automation.
      </SettingsNote>
      {error ? (
        <SettingsNote
          tone="bad"
          role="alert"
          actions={
            <Button type="button" variant="secondary" size="sm" onClick={() => void mutate()}>
              Retry
            </Button>
          }
        >
          <b>Failed to load assignments.</b>{" "}
          {error instanceof Error ? error.message : "The request did not complete."}
        </SettingsNote>
      ) : null}
      <div className="flex flex-col">
        {isLoading && <SkeletonList label="Loading assignments" rowClassName="h-11 rounded-lg" />}
        {!isLoading && !error && assignments.length === 0 && <AssignmentsEmptyState scope={scope} />}
        {assignments.map(a => {
          const detail = assignmentDetail(a)
          return (
            <div key={a.id} data-testid="assignment-row" className="app-list-row app-list-row--tall">
              <span className="app-list-row-lead">
                <StatusIcon
                  state={a.enabled ? runOutcomeIcon(a.last_run_status) : "paused"}
                  label={a.enabled ? `Last run ${a.last_run_status ?? "none"}` : "Disabled"}
                />
              </span>
              <span className="app-list-row-main">
                <span className="app-list-row-title">
                  {getName(a.repo_id, repos)} → {getName(a.agent_id, agents)}
                </span>
                <span className="app-list-row-sub" title={detail}>
                  {detail}
                </span>
              </span>
              <span className="app-list-row-meta">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Assignment actions">
                      <MoreHoriz className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    {jobActions(a)}
                    <DropdownMenuItem disabled={a.can_manage === false} variant="destructive" onSelect={() => void deleteAssignment(a)}>
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
