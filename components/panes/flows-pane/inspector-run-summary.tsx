"use client"

import { cn } from "@/lib/utils"
import { flowRunStatusLabel } from "@/lib/flows/run-presentation"
import { resolveReviewedTargetLink } from "@/lib/flows/run-presentation-links"
import {
  formatRunClock,
  formatRunCost,
  nodeLastRun,
  runDurationMs,
} from "@/lib/flows/node-presentation"
import type { FlowRunRecord } from "@/lib/types"

function statusTone(status: string) {
  if (status === "success") return "text-[var(--flows-tone-success-text)]"
  if (status === "failed") return "text-[var(--flows-tone-danger-text)]"
  return "text-foreground"
}

/**
 * The inspector's footer: how the latest run went for the selection (or the
 * whole automation), what it cost, and where its output landed.
 */
export function InspectorRunSummary({
  run,
  nodeId,
}: {
  run: FlowRunRecord | null
  nodeId: string | null
}) {
  const nodeRun = nodeId ? nodeLastRun(run, nodeId) : null
  const status = !run ? null : nodeId ? nodeRun?.status ?? "not reached" : flowRunStatusLabel(run)
  const duration = formatRunClock(nodeId ? nodeRun?.durationMs : run ? runDurationMs(run) : null)
  const cost = formatRunCost(run?.cost_usd)
  const output = resolveReviewedTargetLink(run)

  return (
    <div data-testid="flows-inspector-run-summary" className="shrink-0 space-y-1.5 border-t border-border px-4 py-3 text-xs text-muted-foreground">
      <div className="flex justify-between gap-3">
        <span>Last run</span>
        {status ? (
          <span className={statusTone(status)}>
            {status}
            {duration ? ` · ${duration}` : ""}
          </span>
        ) : (
          <span>No runs yet</span>
        )}
      </div>
      <div className="flex justify-between gap-3">
        <span>{nodeId ? "Run cost" : "Cost"}</span>
        <span className={cn("font-mono", cost ? "text-foreground" : undefined)}>{cost ?? "n/a"}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Output</span>
        {output ? (
          <a href={output.href} target="_blank" rel="noreferrer" className="font-mono text-foreground underline-offset-2 hover:underline">
            {output.label} ↗
          </a>
        ) : (
          <span>n/a</span>
        )}
      </div>
    </div>
  )
}
