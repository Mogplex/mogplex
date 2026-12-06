"use client"

import { useState } from "react"
import { StatusIcon } from "@/components/kit/status-icon"
import { callEventIcon, callEventLabel, callEventTime } from "@/lib/observability/call-detail"
import type { AiCallEvent } from "@/lib/types"

const SHOWN = 3

/**
 * The call's event timeline beside its properties: the latest three events
 * (glyph, label, wall-clock time) with the rest a click away.
 */
export function CallEventTimeline({ events }: { events: AiCallEvent[] }) {
  const [all, setAll] = useState(false)
  if (events.length === 0) return null
  const shown = all ? events : events.slice(-SHOWN)
  return (
    <section aria-label="Event timeline" className="min-w-0" data-testid="observe-call-timeline">
      <div className="flex h-6 items-center gap-2">
        <h3 className="m-0 text-sm font-normal text-[var(--text-3)]">Event timeline</h3>
        <span className="app-meta ml-auto tabular-nums">{shown.length} of {events.length} events</span>
      </div>
      <ol className="m-0 list-none p-0">
        {shown.map((event) => (
          <li key={event.id} className="flex h-7 items-center gap-2 text-sm" title={event.message ?? undefined}>
            <StatusIcon state={callEventIcon(event.event_type)} className="size-3" />
            <span className="min-w-0 flex-1 truncate text-[var(--text-1)]">{callEventLabel(event)}</span>
            <time dateTime={event.created_at} className="font-mono text-xs text-[var(--text-3)] tabular-nums">{callEventTime(event.created_at)}</time>
          </li>
        ))}
      </ol>
      {events.length > SHOWN && (
        <button type="button" className="app-meta mt-1 hover:text-[var(--text-1)]" onClick={() => setAll((value) => !value)}>
          {all ? "Show latest" : `Show all ${events.length}`}
        </button>
      )}
    </section>
  )
}
