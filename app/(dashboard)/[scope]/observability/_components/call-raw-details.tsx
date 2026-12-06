"use client"

import { StructuredValueViewer } from "@/components/diffs/structured-value-viewer"
import type { AiCall, AiCallEvent } from "@/lib/types"
import { callEventLabel } from "@/lib/observability/call-detail"

/**
 * The raw record behind a call, folded away: tool-call inputs and outputs,
 * event payloads and the call metadata.
 */
export function CallRawDetails({ call, events }: { call: AiCall; events: AiCallEvent[] }) {
  const eventsWithPayload = events.filter((event) => event.payload && Object.keys(event.payload).length > 0)
  return (
    <details className="group text-sm">
      <summary className="app-meta cursor-pointer hover:text-[var(--text-1)]">Raw details</summary>
      <div className="mt-2 space-y-3">
        {call.tool_calls.length > 0 && (
          <div className="space-y-2">
            <div className="text-[var(--text-3)]">Tool calls ({call.tool_calls.length})</div>
            {call.tool_calls.map((toolCall, index) => (
              <div key={index} className="space-y-1 rounded-lg bg-[var(--wash)] p-2">
                <div className="font-mono text-xs text-[var(--text-1)]">{toolCall.name}</div>
                {(toolCall.input ?? toolCall.input_preview) && <StructuredValueViewer value={toolCall.input ?? toolCall.input_preview} className="my-0" stringLanguage="language-json" />}
                {(toolCall.output ?? toolCall.output_preview) && <StructuredValueViewer value={toolCall.output ?? toolCall.output_preview} className="my-0" />}
              </div>
            ))}
          </div>
        )}
        {eventsWithPayload.length > 0 && (
          <div className="space-y-2">
            <div className="text-[var(--text-3)]">Event payloads</div>
            {eventsWithPayload.map((event) => (
              <div key={event.id} className="space-y-1 rounded-lg bg-[var(--wash)] p-2">
                <div className="text-xs text-[var(--text-1)]">{callEventLabel(event)}</div>
                <StructuredValueViewer value={event.payload} className="my-0" stringLanguage="language-json" />
              </div>
            ))}
          </div>
        )}
        <div className="space-y-1">
          <div className="text-[var(--text-3)]">Metadata</div>
          <StructuredValueViewer value={call.metadata || {}} className="my-0" stringLanguage="language-json" />
        </div>
      </div>
    </details>
  )
}
