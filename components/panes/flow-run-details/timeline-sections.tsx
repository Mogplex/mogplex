"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { flowAgentRoleLabel } from "@/lib/flows/graph"
import { formatRunCost } from "@/lib/flows/node-presentation"
import {
  dispatchEventKindLabel,
  dispatchOutcomeLabel,
  formatDuration,
  formatJson,
  getActiveFlowWaits,
  readNodeRunRole,
  readNodeRunSummary,
} from "@/lib/flows/run-presentation"
import { formatRunStamp } from "@/lib/flows/run-timestamps"
import type { FlowRunDetail } from "@/lib/types"
import { RunStatusIcon, runStatusIconState } from "../flows-pane/run-status-icon"
import { RUN_DETAILS_ORDER } from "@/lib/flows/run-details-order"
import { DETAILS_PRE_CLASS, DetailsSection, Disclosure, SectionLabel } from "./primitives"

const ROW_CLASS = "flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-[13px] leading-5"
const META_CLASS = "app-meta flex-none text-right"
const EMPTY_CLASS = "m-0 px-0.5 text-[13px] text-[var(--text-3)]"

const NODE_KIND: Record<string, string> = {
  start: "Trigger",
  agent: "Agent",
  action: "Action",
  condition: "If",
  classify: "Classify",
  parallel: "Parallel",
  join: "Join",
  delay: "Wait",
  await_event: "Await event",
  set_variable: "Set variable",
  transform: "Transform",
  end: "End",
}

/**
 * The status glyph a dispatch outcome reads as. A cancel that is still being
 * carried out reads as running; outcomes that are neither a success nor a
 * failure (cancelled, reconciled, deferred) get no glyph rather than the
 * "did not run" ring, which would misreport them.
 */
function dispatchStatus(outcome: FlowRunDetail["dispatch_events"][number]["outcome"]) {
  if (outcome === "failed" || outcome === "start_failed" || outcome === "cancel_failed" || outcome === "suppressed") return "failed"
  if (outcome === "started" || outcome === "queued" || outcome === "completed") return "success"
  if (outcome === "cancel_requested") return "running"
  return null
}

/**
 * Every node the run touched, with its outcome and time. The failed node is
 * open on load with its error and output under it; any row opens its own.
 */
export function RunExecutionSection({ runDetail }: { runDetail: FlowRunDetail }) {
  const nodeRuns = runDetail.node_runs
  const activeWaits = getActiveFlowWaits(runDetail)
  const ran = nodeRuns.filter((nodeRun) => nodeRun.status !== "skipped" && nodeRun.status !== "pending").length
  const [openId, setOpenId] = useState<string | null>(() => nodeRuns.findLast((nodeRun) => nodeRun.status === "failed")?.id ?? null)

  return (
    <DetailsSection order={RUN_DETAILS_ORDER.nodes} testId="run-details-nodes">
      <SectionLabel meta={nodeRuns.length > 0 ? `${ran} of ${nodeRuns.length} nodes ran` : undefined}>Node execution</SectionLabel>
      {nodeRuns.length === 0 ? <p className={EMPTY_CLASS}>No node-level execution records were captured for this run.</p> : null}
      {nodeRuns.map((nodeRun) => {
        const waiting = activeWaits.some((wait) => wait.node_id === nodeRun.node_id)
        const role = readNodeRunRole(nodeRun.output)
        const summary = readNodeRunSummary(nodeRun.output)
        const output = formatJson(nodeRun.output)
        const open = openId === nodeRun.id
        const kind = role ? flowAgentRoleLabel(role) : (NODE_KIND[nodeRun.node_type] ?? nodeRun.node_type)
        return (
          <div key={nodeRun.id}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : nodeRun.id)}
              className={cn(ROW_CLASS, "hover:bg-[var(--wash)]", open && "bg-[var(--wash)]")}
            >
              <RunStatusIcon state={waiting ? "running" : runStatusIconState(nodeRun.status)} />
              <span className="min-w-0 flex-1 truncate text-[var(--text-2)]">
                {nodeRun.node_label || nodeRun.node_id}
                {waiting ? <span className="text-[var(--text-3)]"> · waiting</span> : null}
              </span>
              <span className="app-chip flex-none max-lg:hidden">{kind}</span>
              <span className={cn(META_CLASS, "lg:w-[104px]")}>{formatDuration(nodeRun.duration_ms)}</span>
            </button>
            {summary ? <p className="m-0 mt-0.5 mb-1 pl-8 text-[13px] text-[var(--text-2)]">{summary}</p> : null}
            {nodeRun.error ? <p className="m-0 mt-0.5 mb-1 pl-8 text-[13px] text-[var(--bad)]">{nodeRun.error}</p> : null}
            {open && output ? (
              <div className="mt-1.5 mb-2 flex flex-col gap-1.5 lg:ml-8">
                <div className="text-xs text-[var(--text-3)]">Node output</div>
                <pre className={cn(DETAILS_PRE_CLASS, "max-h-72")}>{output}</pre>
              </div>
            ) : null}
          </div>
        )
      })}
    </DetailsSection>
  )
}

/** Enqueue, start and control events in order, each with its outcome. */
export function RunDispatchTimelineSection({ runDetail }: { runDetail: FlowRunDetail }) {
  return (
    <DetailsSection order={RUN_DETAILS_ORDER.dispatch} testId="run-details-dispatch">
      <SectionLabel>Dispatch timeline</SectionLabel>
      {runDetail.dispatch_events.length === 0 ? <p className={EMPTY_CLASS}>No dispatch events recorded for this run.</p> : null}
      {runDetail.dispatch_events.map((event) => {
        const eventMetadata = formatJson(event.metadata)
        return (
          <div key={event.id}>
            <div data-testid={`run-details-dispatch-${event.outcome}`} className={ROW_CLASS}>
              {(() => {
                const status = dispatchStatus(event.outcome)
                return status ? <RunStatusIcon state={runStatusIconState(status)} /> : <span aria-hidden className="size-3.5 shrink-0" />
              })()}
              <span className="min-w-0 flex-1 truncate text-[var(--text-2)]">{dispatchOutcomeLabel(event.outcome)}</span>
              <span className={cn(META_CLASS, "min-w-0 truncate")}>
                {dispatchEventKindLabel(event.event_kind)} · {formatRunStamp(event.created_at)}
              </span>
            </div>
            {event.reason ? <p className="m-0 mb-1 pl-8 text-[13px] text-[var(--text-2)]">{event.reason}</p> : null}
            {eventMetadata ? (
              <Disclosure summary="Event metadata" className="pl-6">
                <pre className={DETAILS_PRE_CLASS}>{eventMetadata}</pre>
              </Disclosure>
            ) : null}
          </div>
        )
      })}
    </DetailsSection>
  )
}

type AiCall = FlowRunDetail["ai_calls"][number]

function AiCallDetails({ call }: { call: AiCall }) {
  const callMetadata = formatJson(call.metadata)
  return (
    <div className="pl-2">
      {call.error ? <p className="m-0 mb-1 text-[13px] text-[var(--bad)]">{call.error}</p> : null}
      {call.tool_calls.length > 0 ? (
        <Disclosure summary="Tool calls">
          <div className="flex flex-col gap-2">
            {call.tool_calls.map((toolCall, index) => {
              const toolInput = formatJson(toolCall.input ?? toolCall.input_preview ?? null)
              const toolOutput = formatJson(toolCall.output ?? toolCall.output_preview ?? null)
              return (
                <div key={`${call.id}-${toolCall.name}-${index}`} className="flex flex-col gap-1.5">
                  <div className="text-xs text-[var(--text-2)]">
                    <span className="font-mono">{toolCall.name}</span>
                    <span className="text-[var(--text-3)]"> · {toolCall.duration_ms ? formatDuration(toolCall.duration_ms) : "No duration"}</span>
                  </div>
                  {toolInput ? <pre className={DETAILS_PRE_CLASS}>{toolInput}</pre> : null}
                  {toolOutput ? <pre className={DETAILS_PRE_CLASS}>{toolOutput}</pre> : null}
                </div>
              )
            })}
          </div>
        </Disclosure>
      ) : null}
      {call.events.length > 0 ? (
        <Disclosure summary="Call events">
          <div className="flex flex-col gap-2">
            {call.events.map((event) => {
              const eventPayload = formatJson(event.payload)
              return (
                <div key={event.id} className="flex flex-col gap-1">
                  <div className="text-xs text-[var(--text-3)]">
                    {event.event_type} · {formatRunStamp(event.created_at)}
                    {event.tool_name ? ` · ${event.tool_name}` : ""}
                  </div>
                  {event.message ? <div className="text-[13px] text-[var(--text-2)]">{event.message}</div> : null}
                  {eventPayload ? <pre className={DETAILS_PRE_CLASS}>{eventPayload}</pre> : null}
                </div>
              )
            })}
          </div>
        </Disclosure>
      ) : null}
      {callMetadata ? (
        <Disclosure summary="Call metadata">
          <pre className={DETAILS_PRE_CLASS}>{callMetadata}</pre>
        </Disclosure>
      ) : null}
    </div>
  )
}

/** Each model call: model, status, tokens, tools, time and cost. */
export function RunAiCallsSection({ runDetail }: { runDetail: FlowRunDetail }) {
  const calls = runDetail.ai_calls
  const total = calls.reduce((sum, call) => sum + (call.cost_usd ?? 0), 0)
  return (
    <DetailsSection order={RUN_DETAILS_ORDER.aiCalls} testId="run-details-ai-calls">
      <SectionLabel meta={calls.length > 0 ? `${calls.length} call${calls.length === 1 ? "" : "s"} · ${formatRunCost(total) ?? "$0.00"}` : undefined}>
        AI calls
      </SectionLabel>
      {calls.length === 0 ? <p className={EMPTY_CLASS}>No AI calls were linked to this run.</p> : null}
      {calls.map((call) => {
        const facts = [
          call.type,
          `${call.tool_calls_count} tool call${call.tool_calls_count === 1 ? "" : "s"}`,
          `${call.input_tokens ?? 0} in`,
          `${call.output_tokens ?? 0} out`,
          formatDuration(call.duration_ms),
          formatRunCost(call.cost_usd),
        ].filter(Boolean)
        return (
          <div key={call.id}>
            <div className={cn(ROW_CLASS, "max-lg:flex-col max-lg:items-start max-lg:gap-0 max-lg:py-1")}>
              <span className="flex min-w-0 items-center gap-2.5 lg:w-[220px] lg:flex-none">
                <RunStatusIcon state={runStatusIconState(call.status === "streaming" ? "running" : call.status)} />
                <span className="truncate font-mono text-xs text-[var(--text-2)]">{call.model}</span>
              </span>
              <span className={cn(META_CLASS, "min-w-0 truncate lg:flex-1 max-lg:pl-6 max-lg:text-left")}>{facts.join(" · ")}</span>
            </div>
            <AiCallDetails call={call} />
          </div>
        )
      })}
    </DetailsSection>
  )
}
