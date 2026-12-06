"use client"

import type { ReactNode } from "react"
import { presentSandboxDebug } from "@/lib/sandbox/debug-presenter"
import type { AiCall } from "@/lib/types"

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function firstText(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) return value
  }
  return null
}

function readSlackRunInfo(metadata: Record<string, unknown> | null | undefined) {
  const root = metadata || {}
  const slack = readRecord(root.slack) || {}
  const mode = firstText(slack.mode, root.slack_mode)
  if (!mode) return null
  return {
    mode,
    teamId: firstText(slack.teamId, root.slack_team_id),
    channelId: firstText(slack.channelId),
    slackUserId: firstText(slack.slackUserId, root.slack_user_id),
    slackEmail: firstText(slack.slackEmail),
    attributionMode: firstText(slack.attributionMode, root.slack_attribution_mode),
  }
}

/**
 * A label over its value, as the board's property grid draws it: 12px label,
 * one truncated line. `wrap` lets long identifiers break instead.
 */
export function Prop({ label, mono = false, num = false, wide = false, wrap = false, children }: { label: string; mono?: boolean; num?: boolean; wide?: boolean; wrap?: boolean; children: ReactNode }) {
  const value = [
    "m-0 mt-0.5 text-[var(--text-2)]",
    wrap ? "break-all" : "truncate",
    mono ? "font-mono text-xs" : "",
    num ? "tabular-nums" : "",
  ].join(" ")
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-xs text-[var(--text-4)]">{label}</dt>
      <dd className={value} title={typeof children === "string" ? children : undefined}>{children}</dd>
    </div>
  )
}

const GRID = "m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 lg:grid-cols-4"

/** Sandbox billing and Slack attribution for a call, when it recorded them. */
export function CallBillingDetails({ call }: { call: AiCall }) {
  const aiBillingSource = typeof call.metadata?.ai_billing_source === "string" && call.metadata.ai_billing_source.trim() ? call.metadata.ai_billing_source : null
  const debug = presentSandboxDebug({ sandboxContext: call.sandbox_context ?? null, aiBillingSource })
  const sandboxContext = call.sandbox_context ?? null
  const slack = readSlackRunInfo(call.metadata)
  return (
    <>
      {(sandboxContext || debug.aiBillingLabel) && (
        <section aria-label="Sandbox billing" className="space-y-2">
          <h3 className="m-0 text-sm font-medium text-[var(--text-1)]">Sandbox billing</h3>
          <dl className={GRID}>
            {sandboxContext && (
              <>
                <Prop label="Compute billing">{debug.computeBillingBadgeLabel}</Prop>
                <Prop label="Vercel project" mono wrap>{debug.projectLabel}</Prop>
                <Prop label="Vercel team">{debug.teamLabel}</Prop>
                <Prop label="Sandbox record" mono wrap>{debug.sandboxRecordId || "—"}</Prop>
                <Prop label="Sandbox runtime" mono wrap>{debug.sandboxRuntimeId || "—"}</Prop>
                <Prop label="Preview" wrap>{debug.previewUrl ? <a href={debug.previewUrl} target="_blank" rel="noopener noreferrer" className="break-all hover:underline">{debug.previewUrl}</a> : "—"}</Prop>
              </>
            )}
            {debug.aiBillingLabel && <Prop label="AI billing source">{debug.aiBillingLabel}</Prop>}
          </dl>
        </section>
      )}
      {slack && (
        <section aria-label="Slack" className="space-y-2">
          <h3 className="m-0 text-sm font-medium text-[var(--text-1)]">Slack</h3>
          <dl className={GRID}>
            <Prop label="Mode">{slack.mode.replaceAll("_", " ")}</Prop>
            <Prop label="Attribution">{slack.attributionMode?.replaceAll("_", " ") ?? "—"}</Prop>
            <Prop label="Slack user" mono wrap>{slack.slackUserId ?? "—"}</Prop>
            <Prop label="Workspace" mono wrap>{slack.teamId ?? "—"}</Prop>
            <Prop label="Channel" mono wrap>{slack.channelId ?? "—"}</Prop>
            <Prop label="Slack email" wrap>{slack.slackEmail ?? "—"}</Prop>
          </dl>
        </section>
      )}
    </>
  )
}
