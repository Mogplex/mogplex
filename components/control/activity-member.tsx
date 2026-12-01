"use client"

import { Check, RefreshDouble, WarningTriangle, XmarkCircle } from "iconoir-react"
import { PatchViewer } from "@/components/diffs/patch-viewer"
import type { DiffFile } from "@/lib/control/types"
import type { ActivityMember } from "./activity-summary"
import { CommandBlock } from "./command-block"
import { commandOutput } from "./command-evidence"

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
  if (state === "failed") return { Icon: XmarkCircle, text: "Failed", tone: "text-accent-red" }
  if (state === "running" && live) return { Icon: RefreshDouble, text: "Running", tone: "text-accent-blue motion-safe:animate-spin" }
  if (state === "running") return { Icon: WarningTriangle, text: "Status unconfirmed", tone: "text-accent-amber" }
  return { Icon: Check, text: "Complete", tone: "text-muted-foreground" }
}

/** One tool call inside an activity group. */
export function ActivityMemberRow({ member, live, showDiff }: { member: ActivityMember; live: boolean; showDiff: boolean }) {
  const { event, kind, diff } = member
  const status = memberStatus(event.state, live)
  const details = event.kind === "tool" ? event.details : undefined
  const command = event.kind === "tool" ? event.command : undefined
  const totals = diff ? diffTotals(diff.files) : null
  const path = diff?.files.map(file => file.path).join(", ") || details
  return <div className="flex min-w-0 items-start gap-3 py-1 text-sm" data-testid="tool-activity">
    <status.Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${status.tone}`} />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-3">
        <span className="text-foreground">{event.body}</span>
        {kind === "edit" && path && <span className="min-w-0 truncate font-mono text-xs text-muted-foreground" title={path}>{path}</span>}
        {totals && <span className="font-mono text-xs"><span className="text-addg">+{totals.add}</span> <span className="text-delr">−{totals.del}</span></span>}
        <span className="text-muted-foreground text-xs">{status.text}</span>
      </div>
      {command ? <CommandBlock command={command.command} exitCode={command.exitCode} output={commandOutput(command, event.state === "failed")} running={status.text === "Running"} />
        : kind !== "edit" && details && <details className="mt-1 text-muted-foreground text-xs">
          <summary className="cursor-pointer truncate font-mono hover:text-foreground">{details}</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">{details}</pre>
        </details>}
      {showDiff && diff?.patch && <div className="mt-1.5 max-h-80 overflow-auto overscroll-contain rounded-md">
        <PatchViewer patch={diff.patch} className="my-0" />
      </div>}
    </div>
  </div>
}
