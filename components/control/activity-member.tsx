"use client"

import { useMemo } from "react"
import { Check, RefreshDouble, WarningTriangle, XmarkCircle } from "iconoir-react"
import type { DiffFile } from "@/lib/control/types"
import type { ActivityMember } from "./activity-summary"
import { CommandBlock } from "./command-block"
import { commandOutput } from "./command-evidence"
import { TimelinePatch } from "./timeline-patch"

function diffTotals(files: DiffFile[]) {
  let add = 0
  let del = 0
  for (const file of files) {
    add += Math.abs(Number.parseInt(file.add, 10)) || 0
    del += Math.abs(Number.parseInt(file.del, 10)) || 0
  }
  return { add, del }
}

function memberStatus(state: ActivityMember["event"]["state"], live: boolean) {
  if (state === "failed") return { Icon: XmarkCircle, text: "Failed", tone: "text-[var(--bad)]" }
  if (state === "running" && live) return { Icon: RefreshDouble, text: "Running", tone: "text-[var(--info)] motion-safe:animate-spin" }
  if (state === "running") return { Icon: WarningTriangle, text: "Status unconfirmed", tone: "text-[var(--warn)]" }
  return { Icon: Check, text: "Complete", tone: "text-[var(--text-4)]" }
}

/** One tool call inside an activity group. */
export function ActivityMemberRow({ member, live, deferPatch }: { member: ActivityMember; live: boolean; deferPatch: boolean }) {
  const { event, kind, diff } = member
  const status = memberStatus(event.state, live)
  const running = event.state === "running" && live
  const failed = event.state === "failed"
  const details = event.kind === "tool" ? event.details : undefined
  const command = event.kind === "tool" ? event.command : undefined
  // The evidence object is stable once its tool finishes, so streamed
  // chunks do not re-join every command's output.
  const output = useMemo(() => (command ? commandOutput(command, failed) : ""), [command, failed])
  const totals = diff ? diffTotals(diff.files) : null
  const path = diff?.files.map(file => file.path).join(", ") || details
  return <div className="flex min-w-0 items-start gap-2.5 py-0.5 text-sm" data-testid="tool-activity">
    <status.Icon aria-hidden="true" className={`mt-[3px] size-3.5 shrink-0 ${status.tone}`} strokeWidth={1.8} />
    <div className="min-w-0 flex-1">
      <div className="flex min-h-[22px] flex-wrap items-center gap-x-3">
        <span className="text-[var(--text-2)]">{event.body}</span>
        {(kind === "edit" || diff) && path && <span className="min-w-0 truncate font-mono text-xs text-[var(--text-3)]" title={path}>{path}</span>}
        {totals && <span className="font-mono text-xs"><span className="text-addg">+{totals.add}</span> <span className="text-delr">−{totals.del}</span></span>}
        <span className="app-meta">{status.text}</span>
      </div>
      {command ? <CommandBlock command={command.command} exitCode={command.exitCode} output={output} running={running} />
        : kind !== "edit" && details && <details className="mt-1 text-muted-foreground text-xs">
          <summary className="cursor-pointer truncate font-mono hover:text-foreground">{details}</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">{details}</pre>
        </details>}
      {diff?.patch && <TimelinePatch patch={diff.patch} defer={deferPatch} />}
    </div>
  </div>
}
