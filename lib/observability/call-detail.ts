import type { StatusIconState } from "@/components/kit/status-icon";
import type {
  AutomationCostSource,
  AutomationCostState,
} from "./automation-run-presentation";
import { formatTokensCompact } from "./observe-format";
import type { AiCallEvent } from "@/lib/types";

/** Where a call's cost came from, in words: "AI Gateway" once reconciled. */
export function callCostSourceLabel(
  costSource: AutomationCostSource | undefined,
  hasGatewayGenerationId: boolean
) {
  if (costSource === "gateway") return "AI Gateway";
  if (hasGatewayGenerationId) return "Awaiting AI Gateway";
  if (costSource === "trigger") return "Runtime estimate";
  if (costSource === "manual") return "Manual";
  return "—";
}

const COST_STATE_LABELS: Record<AutomationCostState, string> = {
  reconciled: "Reconciled",
  known: "Recorded",
  partial: "Partial",
  missing: "Success without cost",
  unknown: "Unknown",
};

/** The cost state in words: only a gateway-reconciled cost reads "Reconciled". */
export function callCostStateLabel(costState: AutomationCostState) {
  return COST_STATE_LABELS[costState];
}

/** "986K of 1.24M": cached input against all input, or null when nothing was cached. */
export function cachedInputLabel(
  cacheReadTokens: number | null | undefined,
  inputTokens: number | null | undefined
) {
  if (!cacheReadTokens || cacheReadTokens <= 0) return null;
  return `${formatTokensCompact(cacheReadTokens)} of ${formatTokensCompact(inputTokens)}`;
}

const EVENT_LABELS: Record<AiCallEvent["event_type"], string> = {
  started: "Started",
  status_changed: "Status changed",
  tool_started: "Tool started",
  tool_finished: "Tool finished",
  cancel_requested: "Cancellation requested",
  cancelled: "Cancelled",
  finished: "Finished",
  failed: "Failed",
  log: "Log",
};

/** One timeline line: "Tool call: read_file" for a tool, else the event in words. */
export function callEventLabel(
  event: Pick<AiCallEvent, "event_type" | "tool_name" | "message">
) {
  if (
    event.tool_name &&
    (event.event_type === "tool_started" ||
      event.event_type === "tool_finished")
  ) {
    return `Tool call: ${event.tool_name}`;
  }
  if (event.event_type === "log" && event.message) return event.message;
  return (
    EVENT_LABELS[event.event_type] ?? event.event_type.replaceAll("_", " ")
  );
}

/** The glyph beside a timeline line. */
export function callEventIcon(
  eventType: AiCallEvent["event_type"]
): StatusIconState {
  if (eventType === "failed") return "fail";
  if (eventType === "cancelled" || eventType === "cancel_requested")
    return "paused";
  if (eventType === "tool_started" || eventType === "started") return "run";
  return "done";
}

/** "14:01:07", the event's local wall-clock time. */
export function callEventTime(value: string) {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return "—";
  return new Date(time).toLocaleTimeString("en-GB", { hour12: false });
}
