"use client"

import { Xmark } from "iconoir-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { FlowPatchChange, FlowPatchChangeKind } from "@/lib/flows/graph-patch"
import type { FlowGraphOverlay } from "./use-flow-graph-overlay"

const VERB: Record<FlowPatchChangeKind, string> = {
  added: "Add",
  changed: "Change",
  removed: "Remove",
}

const MARK: Record<FlowPatchChangeKind, string> = {
  added: "+1",
  changed: "~",
  removed: "−1",
}

const DOT: Record<FlowPatchChangeKind, string> = {
  added: "bg-primary",
  changed: "bg-accent-amber",
  removed: "bg-accent-red",
}

/** For a version diff the verbs say what Restore would do to the draft. */
const RESTORE_VERB: Record<FlowPatchChangeKind, string> = {
  added: "Brings back",
  changed: "Reverts",
  removed: "Drops",
}

function formatVersionDate(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
}

export interface FlowPatchReviewPanelProps {
  overlay: FlowGraphOverlay
  changes: FlowPatchChange[]
  /** A version that only rearranges the draft's nodes. */
  layoutDiffers: boolean
  liveVersionId: string | null
  onSelectChange: (nodeId: string) => void
  onRestore: () => void
  onClose: () => void
}

/**
 * The inspector while a patch or a version diff is on the canvas: every
 * change, one line per node. For a patch, a line selects its node so it can be
 * tuned before accepting; for a version, Restore makes the draft that version.
 */
export function FlowPatchReviewPanel({ overlay, changes, layoutDiffers, liveVersionId, onSelectChange, onRestore, onClose }: FlowPatchReviewPanelProps) {
  const isPatch = overlay.kind === "patch"
  const kicker = isPatch
    ? `Patch · ${changes.length} change${changes.length === 1 ? "" : "s"}`
    : `v${overlay.version.version_number}${overlay.version.id === liveVersionId ? " · Live" : ""} vs draft`
  const title = isPatch ? "Proposed by the assistant" : `Version ${overlay.version.version_number}`
  const published = isPatch ? null : formatVersionDate(overlay.version.created_at)

  return (
    <div data-testid="flow-patch-review" data-kind={overlay.kind} className="flows-panel-shell">
      <div className="flows-panel-header justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[10.5px] leading-none font-medium tracking-[0.12em] text-muted-foreground uppercase">{kicker}</div>
          <div className="mt-1 truncate text-sm leading-5 font-semibold text-foreground">{title}</div>
        </div>
        {isPatch ? null : (
          <button type="button" data-testid="flow-version-diff-close" onClick={onClose} aria-label="Close version diff" title="Close version diff"
            className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <Xmark className="size-4" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        {published ? <p className="mb-3 text-xs text-muted-foreground">Published {published}. Outlined nodes show how it differs from your draft.</p> : null}
        {changes.length === 0 ? (
          <p data-testid="flow-patch-review-empty" className="text-sm text-muted-foreground">
            {isPatch
              ? "The assistant left the graph as it is."
              : layoutDiffers
                ? "Same steps as your draft, laid out differently. Restore brings back its layout."
                : "This version matches your draft."}
          </p>
        ) : (
          <ul data-testid="flow-patch-review-changes" className="flex flex-col gap-1">
            {changes.map((change) => (
              <li key={`${change.kind}-${change.nodeId}`}>
                <button
                  type="button"
                  data-testid={`flow-patch-change-${change.nodeId}`}
                  data-kind={change.kind}
                  disabled={!isPatch || change.kind === "removed"}
                  onClick={() => onSelectChange(change.nodeId)}
                  className={cn(
                    "grid w-full grid-cols-[12px_1fr_auto] items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12.5px] text-muted-foreground",
                    "enabled:hover:bg-accent disabled:cursor-default",
                  )}
                >
                  <span aria-hidden="true" className={cn("size-[7px] rounded-full", DOT[change.kind])} />
                  <span className="min-w-0">
                    {(isPatch ? VERB : RESTORE_VERB)[change.kind]}{" "}
                    <b className="font-medium text-foreground">{change.label}</b>
                    {change.context ? ` ${change.context}` : null}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">{MARK[change.kind]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {isPatch && changes.some((change) => change.kind !== "removed") ? (
          <p className="mt-4 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
            Select a proposed node to tune it before you accept. Accept, Discard and Refine are in the assistant at the foot of the canvas.
          </p>
        ) : null}
      </div>
      {isPatch ? null : (
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" variant="ghost" size="sm" className="h-8 text-[13px]" onClick={onClose}>Close</Button>
          <Button type="button" size="sm" data-testid="flow-version-restore" className="h-8 text-[13px] font-semibold shadow-none" disabled={changes.length === 0 && !layoutDiffers} onClick={onRestore}>
            Restore v{overlay.version.version_number}
          </Button>
        </div>
      )}
    </div>
  )
}
