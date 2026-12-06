"use client"

import { useState } from "react"
import { MessageResponse } from "@/components/ai-elements/message"
import { Button } from "@/components/ui/button"
import {
  User,
  Notes,
  Cpu,
  Tools,
  GitBranch,
  WarningTriangle,
  ArrowSeparateVertical,
  CheckCircle,
  XmarkCircle,
  Rocket,
  HelpCircle,
  Check,
  RefreshDouble,
  Key,
  WarningCircle,
} from "iconoir-react"
import type { TimelineEvent, Worktree, PlanEvent, DelegateEvent, DiffEvent, FailEvent, CompareEvent, ApprovalEvent } from "@/lib/control/types"
import { EnvRequestCard } from "./env-request-card"
import { RepositoryCheckCard } from "./repository-check-card"
import { ClampedReport } from "./clamped-report"
import { CommandBlock } from "./command-block"
import { commandOutput } from "./command-evidence"
import { TimelinePatch } from "./timeline-patch"
import { displayLabel, displayTime, MessageAvatar, planMeta, PlanStepState } from "./timeline-card-parts"
import "./timeline-card.css"

export type ToolApprovalResponse = {
  approvalId: string
  toolCallId: string
  approved: boolean
  reason?: string
}

type Props = {
  event: TimelineEvent
  active?: boolean
  deferPatch?: boolean
  eventIndex: number
  getWorktree: (id: string) => Worktree | undefined
  onApprove: (eventIndex: number) => void
  onToolApprovalResponse?: (response: ToolApprovalResponse) => void
}

/* The glyph carries the kind; semantic colour only on states that need it. */
const KIND_STYLES: Record<string, { icon: typeof User; fg: string }> = {
  user: { icon: User, fg: "" },
  assistant: { icon: Cpu, fg: "" },
  progress: { icon: CheckCircle, fg: "text-[var(--info)]" },
  plan: { icon: Notes, fg: "" },
  delegate: { icon: Cpu, fg: "" },
  tool: { icon: Tools, fg: "" },
  diff: { icon: GitBranch, fg: "" },
  fail: { icon: XmarkCircle, fg: "text-[var(--bad)]" },
  conflict: { icon: WarningTriangle, fg: "text-[var(--bad)]" },
  compare: { icon: ArrowSeparateVertical, fg: "" },
  approval: { icon: WarningCircle, fg: "text-[var(--warn)]" },
  git: { icon: GitBranch, fg: "" },
  deploy: { icon: Rocket, fg: "" },
  question: { icon: HelpCircle, fg: "text-[var(--warn)]" },
  done: { icon: Check, fg: "" },
  env_request: { icon: Key, fg: "text-[var(--warn)]" },
}

const WORKTREE_STATE_DOT: Record<string, string> = {
  implementing: "bg-[var(--info)]",
  approval: "bg-[var(--warn)]",
  failed: "bg-[var(--bad)]",
  blocked: "bg-[var(--bad)]",
  paused: "bg-[var(--text-4)]",
  archived: "bg-[var(--text-4)]/50",
}

function ToolApprovalCard({
  event,
  eventIndex,
  onApprove,
  onToolApprovalResponse,
}: {
  event: ApprovalEvent
  eventIndex: number
  onApprove: (eventIndex: number) => void
  onToolApprovalResponse?: (response: ToolApprovalResponse) => void
}) {
  const [note, setNote] = useState("")
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null)
  const [responded, setResponded] = useState(false)

  // This is a tool approval (AI SDK) if it has approvalId and toolCallId
  const isToolApproval = !!(event.approvalId && event.toolCallId)

  const handleResponse = (approved: boolean) => {
    if (!isToolApproval || !event.approvalId || !event.toolCallId) return
    if (responded || submitting) return
    const action = approved ? "approve" : "deny"
    setSubmitting(action)
    // Call the callback with the response
    onToolApprovalResponse?.({
      approvalId: event.approvalId,
      toolCallId: event.toolCallId,
      approved,
      reason: note.trim() || undefined,
    })
    setResponded(true)
    setSubmitting(null)
  }

  // Already resolved
  if (event.resolved) {
    const isDenied = event.resolved.toLowerCase().includes("denied")
    return (
      <div className="mt-2 space-y-2">
        {event.approvalText && (
          <p className="text-sm text-[var(--text-3)]">{event.approvalText}</p>
        )}
        {event.toolName && event.inputSummary ? (
          <div className="control-code">
            <span className="app-chip">{event.toolName}</span>
            <code className="control-code-text">{event.inputSummary}</code>
          </div>
        ) : null}
        <div className={`inline-flex items-center gap-2 text-xs font-medium ${isDenied ? "text-[var(--bad)]" : "text-[var(--ok)]"}`}>
          {isDenied ? <XmarkCircle className="size-3.5" strokeWidth={1.8} aria-hidden="true" /> : <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />}
          {event.resolved}
        </div>
      </div>
    )
  }

  // Tool approval pending
  if (isToolApproval) {
    return (
      <div className="mt-2 space-y-3">
        {event.approvalText && (
          <p className="text-sm text-[var(--text-3)]">{event.approvalText}</p>
        )}
        {event.toolName && (
          <div className="control-code">
            <span className="app-chip">{event.toolName}</span>
            {event.inputSummary ? <code className="control-code-text">{event.inputSummary}</code> : null}
          </div>
        )}
        <div className="control-approve-row">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note to the agent"
            maxLength={500}
            disabled={responded || submitting !== null}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleResponse(false)}
            disabled={responded || submitting !== null}
          >
            {submitting === "deny" ? "Denying..." : "Deny"}
          </Button>
          <Button
            type="button"
            onClick={() => handleResponse(true)}
            disabled={responded || submitting !== null}
          >
            {submitting === "approve" ? "Approving..." : "Approve"}
          </Button>
        </div>
      </div>
    )
  }

  // Legacy approval (non-tool)
  return (
    <div className="mt-2 space-y-3">
      {event.approvalText && (
        <p className="text-sm text-[var(--text-3)]">{event.approvalText}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => onApprove(eventIndex)}>
          Approve merge
        </Button>
      </div>
    </div>
  )
}

export function TimelineCard({ event, eventIndex, getWorktree, onApprove, onToolApprovalResponse, active = false, deferPatch = false }: Props) {
  if (event.kind === "verification") return <RepositoryCheckCard event={event} />
  const style = KIND_STYLES[event.kind] || KIND_STYLES.tool
  const inProgress = active && event.kind === "progress" && event.state === "running"
  const Icon = inProgress ? RefreshDouble : style.icon
  const isSubdued = event.kind === "tool" || event.kind === "delegate"
  const isUser = event.kind === "user"
  const isMessage = isUser || event.kind === "assistant"
  const time = displayTime(event)

  return (
    <div className={`${isMessage ? "" : "app-panel app-panel--flush"} ${isSubdued ? "opacity-80" : ""}`}>
      {/* Header */}
      <div className={isMessage ? "control-msg-head" : "app-panel-head"}>
        {isMessage ? (
          <MessageAvatar kind={isUser ? "user" : "assistant"} />
        ) : (
          <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${style.fg || "text-[var(--text-3)]"} ${inProgress ? "motion-safe:animate-spin" : ""}`} strokeWidth={1.8} />
        )}
        <span className="control-msg-name">{displayLabel(event)}</span>
        {time ? <span className="control-msg-time">{time}</span> : null}
      </div>

      {/* Body */}
      <div className={isMessage ? "control-msg-body" : "control-card-body"}>
        {event.body && (event.kind === "assistant" ? (
          <ClampedReport streaming={event.streaming === true && active}>
            <MessageResponse className="text-sm leading-6">{event.body}</MessageResponse>
          </ClampedReport>
        ) : (
          <MessageResponse className="text-sm leading-6">
            {event.body}
          </MessageResponse>
        ))}

        {/* Plan steps */}
        {event.kind === "plan" && (
          <div className="app-panel app-panel--flush mt-3 overflow-hidden">
            <div className="app-panel-head">
              Execution Plan
              <span className="app-meta">
                {planMeta((event as PlanEvent).steps)}
              </span>
            </div>
            {(event as PlanEvent).steps.map((step) => (
              <div key={step.n} className="control-plan-step">
                <span className="control-plan-n">{step.n}</span>
                <span className="min-w-0 flex-1">{step.text}</span>
                <PlanStepState state={step.state} />
              </div>
            ))}
            {(event as PlanEvent).approvable && (
              <div className="flex items-center gap-2 border-t border-[var(--line)] px-3 py-2">
                <Button type="button" onClick={() => onApprove(eventIndex)}>
                  Approve plan and build
                </Button>
              </div>
            )}
            {(event as PlanEvent).planApproved && (
              <div className="flex items-center gap-2 border-t border-[var(--line)] px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ok)]">
                  <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
                  Plan accepted
                </span>
              </div>
            )}
          </div>
        )}

        {/* Delegate chips */}
        {event.kind === "delegate" && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(event as DelegateEvent).chips.map((chipId) => {
              const wt = getWorktree(chipId)
              return (
                <span key={chipId} className="app-chip">
                  <span className={`size-1.5 rounded-full ${WORKTREE_STATE_DOT[wt?.state || "archived"]}`} />
                  {chipId} {wt && `· ${wt.agent}`}
                </span>
              )
            })}
          </div>
        )}

        {/* Diff files */}
        {event.kind === "diff" && (
          <div className="mt-2 space-y-1">
            {(event as DiffEvent).files.map((file) => (
              <div key={file.path} className="flex items-center gap-2 font-mono text-xs">
                <span className="truncate text-[var(--text-2)]">{file.path}</span>
                <span className="ml-auto text-addg">{file.add}</span>
                <span className="text-delr">{file.del}</span>
              </div>
            ))}
            {(event as DiffEvent).patch ? (
              <TimelinePatch patch={(event as DiffEvent).patch!} defer={deferPatch} />
            ) : null}
          </div>
        )}

        {/* Fail log */}
        {event.kind === "fail" && event.command && (
          <CommandBlock command={event.command.command} exitCode={event.command.exitCode} output={commandOutput({ ...event.command, stderr: event.log }, true)} />
        )}
        {event.kind === "fail" && !event.command && (
          <pre className="control-cmd-out mt-2 rounded-md border-0 bg-[var(--wash)]">
            {(event as FailEvent).log}
          </pre>
        )}

        {/* Compare columns */}
        {event.kind === "compare" && (
          <div className="mt-2 flex gap-3">
            {(event as CompareEvent).columns.map((colId) => {
              const wt = getWorktree(colId)
              if (!wt) return null
              return (
                <div key={colId} className="app-panel flex-1 p-3">
                  <div className="mb-2 flex items-center gap-1.5">
                    <span className={`size-1.5 rounded-full ${WORKTREE_STATE_DOT[wt.state]}`} />
                    <span className="font-mono text-xs font-medium">
                      {colId} · {wt.agent}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-3)]">Files changed</span>
                      <span>{wt.files}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-3)]">Checks</span>
                      <span className={wt.checks === "14/14" ? "text-[var(--ok)]" : "text-[var(--warn)]"}>
                        {wt.checks}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-3)]">Risk</span>
                      <span className="text-[var(--warn)]">{wt.risk}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {event.kind === "env_request" && <EnvRequestCard event={event} />}

        {/* Approval */}
        {event.kind === "approval" && (
          <ToolApprovalCard
            event={event as ApprovalEvent}
            eventIndex={eventIndex}
            onApprove={onApprove}
            onToolApprovalResponse={onToolApprovalResponse}
          />
        )}
      </div>
    </div>
  )
}
