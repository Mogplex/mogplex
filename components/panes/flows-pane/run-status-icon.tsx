import { CheckCircle, XmarkCircle } from "iconoir-react"
import { cn } from "@/lib/utils"

export type RunStatusIconState = "done" | "fail" | "running" | "skip" | "paused" | "draft"

/** Maps a node or run status onto the four board glyphs. */
export function runStatusIconState(status: string | null | undefined): RunStatusIconState {
  if (status === "success") return "done"
  if (status === "failed" || status === "cancelled") return "fail"
  if (status === "running" || status === "pending" || status === "waiting") return "running"
  return "skip"
}

const LABEL: Record<RunStatusIconState, string> = {
  done: "Succeeded",
  fail: "Failed",
  running: "Running",
  skip: "Did not run",
  paused: "Paused",
  draft: "Draft",
}

/**
 * The board's 14px run status glyphs: ring check (green), ring x (red), half
 * ring (blue, running), dashed ring (skipped or not reached), and for an
 * automation that is not live: ring with bars (paused), dotted ring (draft).
 */
export function RunStatusIcon({ state, className }: { state: RunStatusIconState; className?: string }) {
  const base = cn("size-3.5 shrink-0", className)
  if (state === "done") return <CheckCircle role="img" aria-label={LABEL.done} data-status={state} className={cn(base, "text-[var(--ok)]")} />
  if (state === "fail") return <XmarkCircle role="img" aria-label={LABEL.fail} data-status={state} className={cn(base, "text-[var(--bad)]")} />
  return (
    <svg role="img" aria-label={LABEL[state]} data-status={state} viewBox="0 0 24 24" fill="none" strokeWidth={1.5} className={cn(base, state === "running" ? "text-[var(--info)]" : state === "paused" ? "text-[var(--text-3)]" : "text-[var(--text-4)]")}>
      {state === "running" ? (
        <>
          <circle cx="12" cy="12" r="9.25" stroke="currentColor" opacity={0.3} />
          <path d="M12 2.75a9.25 9.25 0 0 1 0 18.5" stroke="currentColor" strokeLinecap="round" />
        </>
      ) : state === "paused" ? (
        <>
          <circle cx="12" cy="12" r="9.25" stroke="currentColor" />
          <path d="M9.75 8.5v7M14.25 8.5v7" stroke="currentColor" strokeLinecap="round" />
        </>
      ) : state === "draft" ? (
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeDasharray="1.7 3.8" strokeLinecap="round" />
      ) : (
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeDasharray="2.6 2.6" />
      )}
    </svg>
  )
}
