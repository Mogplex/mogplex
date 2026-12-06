"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { NavArrowRight } from "iconoir-react"
import { formatCount } from "@/lib/observability/observe-format"

const ROW_CLASS = "flex min-h-11 w-full cursor-pointer list-none items-center gap-2 px-4 text-left text-sm font-medium text-[var(--text-1)] [&::-webkit-details-marker]:hidden"

function Label({ total }: { total: number | undefined }) {
  return (
    <>
      <NavArrowRight aria-hidden="true" className="size-3.5 flex-none text-[var(--text-3)] transition-transform group-open:rotate-90" />
      <span className="min-w-0 flex-1 truncate">Failure history in selected dates</span>
      {total !== undefined && <span className="font-normal text-[var(--text-3)] tabular-nums">{formatCount(total)}</span>}
    </>
  )
}

/** On the Attention tab: a disclosure at the panel's foot that opens the failure table. */
export function FailureHistoryDisclosure({ total, open, onOpenChange, focusOnMount = false, onFocused, children }: {
  total: number | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Arriving from the Usage column: move focus and the viewport to this row. */
  focusOnMount?: boolean
  onFocused?: () => void
  children: ReactNode
}) {
  const summary = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!focusOnMount || !summary.current) return
    summary.current.focus({ preventScroll: true })
    summary.current.scrollIntoView({ block: "start" })
    onFocused?.()
  }, [focusOnMount, onFocused])
  return (
    <details className="group" open={open} onToggle={(event) => onOpenChange(event.currentTarget.open)}>
      <summary ref={summary} className={ROW_CLASS}><Label total={total} /></summary>
      <div className="border-t border-[var(--line)] p-4">
        <p className="app-meta mt-0 mb-3">Past failures and recovery attempts are history, not a count of unresolved problems.</p>
        {children}
      </div>
    </details>
  )
}

/** Beside Usage: the same row, opening the history on the Attention tab where the table has room. */
export function FailureHistoryLink({ total, onOpen }: { total: number | undefined; onOpen: () => void }) {
  return <button type="button" className={ROW_CLASS} onClick={onOpen}><Label total={total} /></button>
}
