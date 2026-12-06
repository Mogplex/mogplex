import Link from "next/link"
import { useParams } from "next/navigation"
import type { ObservabilityJobDetail } from "@/lib/types"
import { StatusIcon } from "@/components/kit/status-icon"
import { runStatusIcon } from "@/lib/observability/run-status-icon"
import { formatDispatchOutcome, formatDispatchReason, formatCostUsd, formatDuration } from "@/lib/observability/formatters"

export function RunTimeline({ run, latestOnly = false }: { run: ObservabilityJobDetail; latestOnly?: boolean }) {
  const events = [
    ...(run.dispatch_events.length ? run.dispatch_events : run.latest_dispatch_event ? [run.latest_dispatch_event] : []).map((event) => ({ id: event.id, at: event.created_at, label: formatDispatchOutcome(event.outcome), detail: formatDispatchReason(event.reason, event.metadata) })),
    ...run.ai_calls.flatMap((call) => call.events.map((event) => ({ id: event.id, at: event.created_at, label: event.tool_name ? `${event.event_type.startsWith("tool_") ? "Tool call" : event.event_type.replaceAll("_", " ")}: ${event.tool_name}` : event.event_type.replaceAll("_", " "), detail: event.message }))),
  ].map((event) => ({ ...event, label: event.label.charAt(0).toUpperCase() + event.label.slice(1) }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  if (latestOnly) {
    const latest = events.at(-1)
    return <section>
      <div className="app-section-label"><h3 className="m-0 text-xs font-normal">Latest recorded activity</h3>{latest && <time className="app-meta" dateTime={latest.at}>{new Date(latest.at).toLocaleTimeString()}</time>}</div>
      {latest ? <div className="observe-ins-activity"><StatusIcon state={runStatusIcon(run.status)} /><div className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-1)]">{latest.label}</div>{latest.detail && <span className="app-meta min-w-0 max-w-[50%] truncate" title={latest.detail}>{latest.detail}</span>}</div>
        : <p className="m-0 text-sm text-[var(--text-3)]">No detailed events were recorded for this run. Its status above is the latest stored state.</p>}
    </section>
  }
  return <section className="space-y-3"><h3 className="m-0 text-sm font-medium">Execution timeline</h3>
    {events.length === 0 ? <p className="text-sm text-muted-foreground">No detailed events were recorded for this run. Its status above is the latest stored state.</p> : <ol className="divide-y divide-border">{events.map((event) => <li key={event.id} className="space-y-1 py-3"><p className="text-sm font-medium">{event.label}</p>{event.detail && <p className="whitespace-pre-wrap break-words text-sm leading-6">{event.detail}</p>}<time className="text-xs text-muted-foreground" dateTime={event.at}>{new Date(event.at).toLocaleString()}</time></li>)}</ol>}
  </section>
}

export function RunUsage({ run }: { run: ObservabilityJobDetail }) {
  const { scope } = useParams<{ scope: string }>()
  return <section className="space-y-3"><h3 className="m-0 text-sm font-medium">AI calls ({run.ai_calls.length})</h3><p className="text-sm text-muted-foreground">Recorded usage, not a cost estimate. Missing cost is not zero.</p>
    {run.ai_calls.length === 0 ? <p className="text-sm">No AI calls were recorded.</p> : <ul className="divide-y divide-border">{run.ai_calls.map((call) => <li key={call.id} className="space-y-2 py-3"><Link className="break-all text-sm underline underline-offset-4" href={`/${scope}/observability?view=usage&call_id=${call.id}`}>{call.model}</Link><p className="text-sm tabular-nums">{formatCostUsd(call.cost_usd)} · {formatDuration(call.duration_ms)} · {call.tool_calls_count ?? 0} tools</p><p className="text-xs text-muted-foreground">{call.input_tokens?.toLocaleString() ?? "Unrecorded"} input tokens · {call.output_tokens?.toLocaleString() ?? "Unrecorded"} output tokens</p></li>)}</ul>}
  </section>
}
