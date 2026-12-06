"use client"

import { DEFAULT_FLOW_SCHEDULE } from "@/lib/flows/schedule-defaults"
import type { FlowDraftSnapshot } from "@/lib/flows/editor"
import {
  buildTriggerFilter,
  SINGLE_INSTALLATION_TRIGGER_EVENTS,
} from "@/lib/flows/trigger-accounts"
import type { FlowStartFilter, TriggerEvent } from "@/lib/types"
import { EVENT_OPTIONS } from "./constants"

export function readFlowTabFromLocation(): "editor" | "runs" {
  if (typeof window === "undefined") return "editor"
  return new URL(window.location.href).searchParams.get("tab") === "runs" ? "runs" : "editor"
}

export function isMacPrimaryModifier() {
  if (typeof navigator === "undefined") return false
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform)
}

export function createDraftHistory(snapshot: FlowDraftSnapshot) {
  return {
    past: [] as FlowDraftSnapshot[],
    present: snapshot,
    future: [] as FlowDraftSnapshot[],
  }
}

export function startDataForEvent(
  data: Record<string, unknown>,
  nextEvent: TriggerEvent,
): Record<string, unknown> {
  const filtered = dropMultiAccountScopeForEvent(
    stripAuthorFilterForEvent(data, nextEvent),
    nextEvent,
  )
  const {
    labelName: _labelName,
    labelPrOnly: _labelPrOnly,
    tagPattern: _tagPattern,
    dependabotAlertActions: _dependabotAlertActions,
    scheduleCron: _scheduleCron,
    scheduleTimezone: _scheduleTimezone,
    scheduleRunAt: _scheduleRunAt,
    slackTeamId: _slackTeamId,
    slackChannelId: _slackChannelId,
    slackChannelName: _slackChannelName,
    ...rest
  } = filtered

  return {
    ...rest,
    event: nextEvent,
    label: EVENT_OPTIONS.find((option) => option.value === nextEvent)?.label || data.label,
    ...(nextEvent === "dependabot_alert"
      ? { dependabotAlertActions: ["created"] }
      : {}),
    ...(nextEvent === "schedule"
      ? { ...DEFAULT_FLOW_SCHEDULE }
      : {}),
  }
}

// The "PR authors" control only renders for pr_opened, so switching to another
// event must also drop authorFilter from the node data — a hidden
// dependabot_only fails closed on events without PR-author context and would
// silently stop the flow from routing.
export function stripAuthorFilterForEvent(
  data: Record<string, unknown>,
  nextEvent: string,
): Record<string, unknown> {
  if (nextEvent === "pr_opened") return data
  const filter = data.filter as FlowStartFilter | undefined
  if (!filter?.authorFilter) return data
  const { authorFilter: _omit, ...restFilter } = filter
  const isEmpty =
    (restFilter.scope ?? "all") === "all" &&
    !restFilter.installationIds?.length &&
    !restFilter.repos?.length
  if (isEmpty) {
    const { filter: _omitFilter, ...restData } = data
    return restData
  }
  return { ...data, filter: restFilter }
}

// Schedule, webhook, and Slack triggers bind one installation, and publishing
// rejects a filter listing others. Switching a multi-account GitHub trigger to
// one of them drops the list, so it binds the flow's own installation, which
// is also what the editor shows.
function dropMultiAccountScopeForEvent(
  data: Record<string, unknown>,
  nextEvent: TriggerEvent,
): Record<string, unknown> {
  if (!SINGLE_INSTALLATION_TRIGGER_EVENTS.has(nextEvent)) return data
  const filter = data.filter as FlowStartFilter | undefined
  if (!filter?.installationIds || filter.installationIds.length <= 1) return data
  const next = buildTriggerFilter(
    [],
    filter.repos ?? [],
    filter.authorFilter ?? "any",
    // Scope only filters GitHub deliveries; it means nothing here.
    "all",
  )
  if (next) return { ...data, filter: next }
  const { filter: _omitFilter, ...restData } = data
  return restData
}
