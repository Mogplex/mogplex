"use client"

import { useId, useState } from "react"
import { Check, NavArrowDown, RefreshDouble, WarningTriangle, XmarkCircle } from "iconoir-react"
import { ActivityMemberRow } from "./activity-member"
import { summarizeActivity, type ActivityMember, type ActivityStatus } from "./activity-summary"

const STATUS_ICON: Record<ActivityStatus, { Icon: typeof Check; tone: string }> = {
  running: { Icon: RefreshDouble, tone: "text-accent-blue motion-safe:animate-spin" },
  failed: { Icon: XmarkCircle, tone: "text-accent-red" },
  unconfirmed: { Icon: WarningTriangle, tone: "text-accent-amber" },
  done: { Icon: Check, tone: "text-muted-foreground" },
}

/**
 * Consecutive tool work as one line: "Read 4 files · Ran 3 commands".
 * Collapsed once finished; open while any member is live so the current
 * command stays in view. Members stay mounted while collapsed so their
 * open details survive a new turn.
 */
export function ActivityGroup({ members, isLive }: { members: ActivityMember[]; isLive: (member: ActivityMember) => boolean }) {
  const listId = useId()
  const summary = summarizeActivity(members, isLive)
  const [choice, setChoice] = useState<boolean | null>(null)
  // Patch viewers load on first open and stay loaded while collapsed.
  const [diffsLoaded, setDiffsLoaded] = useState(false)
  const expanded = choice ?? summary.status === "running"
  const { Icon, tone } = STATUS_ICON[summary.status]
  return <div className="min-w-0" data-testid="activity-group">
    <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => { setChoice(!expanded); setDiffsLoaded(true) }} className="group flex w-full min-w-0 items-center gap-3 rounded-md py-1 text-left text-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <Icon aria-hidden="true" className={`size-4 shrink-0 ${tone}`} />
      <span className="min-w-0 truncate text-foreground">{summary.label}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{summary.statusText}</span>
      <NavArrowDown aria-hidden="true" className={`size-3.5 shrink-0 text-muted-foreground ${expanded ? "" : "-rotate-90"}`} />
    </button>
    <div id={listId} hidden={!expanded} className="mt-1 ml-2 space-y-1 border-l border-border pl-4">
      {members.map(member => <ActivityMemberRow key={member.event.id ?? `member-${member.index}`} member={member} live={isLive(member)} showDiff={expanded || diffsLoaded} />)}
    </div>
  </div>
}
