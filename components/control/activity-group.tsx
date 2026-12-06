"use client"

import { useId, useMemo, useState } from "react"
import { Check, NavArrowDown, RefreshDouble, WarningTriangle, XmarkCircle } from "iconoir-react"
import { ActivityMemberRow } from "./activity-member"
import { CommandBlock } from "./command-block"
import { commandOutput } from "./command-evidence"
import { summarizeActivity, type ActivityMember, type ActivityStatus } from "./activity-summary"

const STATUS_ICON: Record<ActivityStatus, { Icon: typeof Check; tone: string }> = {
  running: { Icon: RefreshDouble, tone: "text-[var(--info)] motion-safe:animate-spin" },
  failed: { Icon: XmarkCircle, tone: "text-[var(--bad)]" },
  unconfirmed: { Icon: WarningTriangle, tone: "text-[var(--warn)]" },
  done: { Icon: Check, tone: "text-[var(--text-4)]" },
}

/**
 * Consecutive tool work as one line: "Read 4 files · Ran 3 commands".
 * Collapsed once finished; open while any member is live so the current
 * command stays in view. Members stay mounted while collapsed so their
 * open details survive a new turn. A finished, collapsed group keeps its
 * last command's card open under the row, so what ran is visible without
 * opening the group.
 */
export function ActivityGroup({ members, isLive, isDeferred }: { members: ActivityMember[]; isLive: (member: ActivityMember) => boolean; isDeferred: (member: ActivityMember) => boolean }) {
  const listId = useId()
  const summary = summarizeActivity(members, isLive)
  const [choice, setChoice] = useState<boolean | null>(null)
  const expanded = choice ?? summary.status === "running"
  const { Icon, tone } = STATUS_ICON[summary.status]
  const lastCommand = useMemo(() => {
    for (let i = members.length - 1; i >= 0; i -= 1) {
      const event = members[i].event
      if (event.kind === "tool" && event.command) return { command: event.command, failed: event.state === "failed" }
    }
    return null
  }, [members])
  const pinned = !expanded && summary.status !== "running" ? lastCommand : null
  return <div className="min-w-0" data-testid="activity-group">
    <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setChoice(!expanded)} className="control-activity">
      <Icon aria-hidden="true" className={tone} strokeWidth={1.8} />
      <span className="control-activity-label">{summary.label}</span>
      <span className="control-activity-status">{summary.statusText}</span>
      <NavArrowDown aria-hidden="true" className={`size-3 shrink-0 text-[var(--text-4)] ${expanded ? "" : "-rotate-90"}`} strokeWidth={2} />
    </button>
    {pinned ? <div className="control-activity-pinned">
      <CommandBlock command={pinned.command.command} exitCode={pinned.command.exitCode} output={commandOutput(pinned.command, pinned.failed)} />
    </div> : null}
    <div id={listId} hidden={!expanded} className="control-activity-list space-y-1">
      {members.map(member => <ActivityMemberRow key={member.event.id ?? `member-${member.index}`} member={member} live={isLive(member)} deferPatch={isDeferred(member)} />)}
    </div>
  </div>
}
