"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"

/** About 20 lines of report text at the timeline's 24px line height. */
export const REPORT_CLAMP_PX = 480

/**
 * Long assistant reports stop at about 20 lines with a fade and a toggle.
 * Text that is still streaming is never clamped.
 */
export function ClampedReport({ streaming = false, children }: { streaming?: boolean; children: ReactNode }) {
  const contentId = useId()
  const innerRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    const measure = () => setOverflowing(inner.offsetHeight > REPORT_CLAMP_PX)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [])

  const clamped = !streaming && !expanded
  return <div data-testid="assistant-report">
    <div id={contentId} className="relative overflow-hidden" style={clamped ? { maxHeight: REPORT_CLAMP_PX } : undefined}>
      <div ref={innerRef}>{children}</div>
      {clamped && overflowing && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-950 to-transparent" />}
    </div>
    {!streaming && overflowing && <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(value => !value)} className="mt-1 rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      {expanded ? "Show less" : "Show full report"}
    </button>}
  </div>
}
