"use client"

import { cn } from "@/lib/utils"
import type { FlowCanvasNode } from "@/lib/flows/editor"
import { formatRunCost } from "@/lib/flows/node-presentation"
import type { RunReplayFrame } from "@/lib/flows/run-replay"
import { formatDuration } from "@/lib/flows/run-presentation"
import { nodeKicker } from "./inspector-panel"
import { RunStatusIcon, runStatusIconState } from "./run-status-icon"

const RAN = new Set(["success", "failed", "running", "cancelled"])

export type ReplayNodeRow = {
  id: string
  title: string
  sub: string
  meta: string | null
  status: string | null
  ran: boolean
}

function metrics(durationMs: number | null, costUsd: number | null) {
  const parts = [durationMs === null ? null : formatDuration(durationMs), formatRunCost(costUsd)].filter(Boolean)
  return parts.length > 0 ? parts.join(" · ") : null
}

/**
 * Every node of the replayed graph as the board's phone list: the nodes the
 * run reached in the order it reached them, then the rest top to bottom. The
 * second line names the kind, then the error, or why the node did not run.
 */
export function replayNodeRows(
  nodes: FlowCanvasNode[],
  frame: RunReplayFrame,
  stepOrder: string[],
  triggerProvider: string,
): ReplayNodeRow[] {
  const position = new Map(stepOrder.map((nodeId, index) => [nodeId, index]))
  const sorted = [...nodes].sort((a, b) => {
    const pa = position.get(a.id) ?? Number.POSITIVE_INFINITY
    const pb = position.get(b.id) ?? Number.POSITIVE_INFINITY
    if (pa !== pb) return pa - pb
    return a.position.y - b.position.y || a.position.x - b.position.x
  })
  return sorted.map((node) => {
    const state = frame.nodes.get(node.id)
    const lastRun = state?.lastRun ?? null
    const status = lastRun?.status ?? null
    const ran = status !== null && RAN.has(status)
    const kind = nodeKicker(node, triggerProvider)
    const failure = status === "failed" ? state?.note?.split("\n")[0] : null
    const reason = ran ? failure : status === "skipped" ? "skipped" : "not reached"
    return {
      id: node.id,
      title: String(node.data.label || kind),
      sub: reason ? `${kind} · ${reason}` : kind,
      meta: ran && lastRun ? metrics(lastRun.durationMs, lastRun.costUsd) : null,
      status,
      ran,
    }
  })
}

/**
 * The phone replay's node list (board option A), in place of the canvas. A
 * tap opens the node in the inspector sheet; the failed node starts washed.
 */
export function ReplayNodeList({
  rows,
  highlightedNodeId,
  onSelectNode,
}: {
  rows: ReplayNodeRow[]
  highlightedNodeId: string | null
  onSelectNode: (nodeId: string) => void
}) {
  const ran = rows.filter((row) => row.ran).length
  const skipped = rows.filter((row) => row.status === "skipped").length
  const notReached = rows.length - ran - skipped
  const counts = [`${ran} ran`, skipped > 0 ? `${skipped} skipped` : null, notReached > 0 ? `${notReached} not reached` : null]
  return (
    <section aria-label="Nodes" data-testid="flow-replay-node-list" className="flows-replay-nodes">
      <div className="app-section-label px-2">
        Nodes
        <span className="app-meta">
          {counts.filter(Boolean).join(" · ")}
        </span>
      </div>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              data-testid={`flow-replay-node-${row.id}`}
              aria-current={row.id === highlightedNodeId ? "true" : undefined}
              onClick={() => onSelectNode(row.id)}
              className={cn("app-list-row app-list-row--tall w-full text-left", row.id === highlightedNodeId && "bg-[var(--wash)]")}
            >
              <span className="app-list-row-lead">
                <RunStatusIcon state={row.ran ? runStatusIconState(row.status) : "skip"} />
              </span>
              <span className="app-list-row-main">
                <span className="app-list-row-title">{row.title}</span>
                <span className="app-list-row-sub">{row.sub}</span>
              </span>
              {row.meta ? <span className="app-meta shrink-0">{row.meta}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
