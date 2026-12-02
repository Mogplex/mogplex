import {
  parseSessionPlan,
  PLAN_STEP_STATE_LABELS,
  type ControlSessionMode,
  type SessionPlan,
} from "@/lib/control/session-plan";
import { ClientFetchError } from "@/lib/client-fetch";
import type { PlanEvent, TimelineEvent } from "@/lib/control/types";

/**
 * A plan_mission result that wrote new steps becomes a plan card. State-only
 * updates stay compact progress rows; the Plan panel shows them ticking.
 */
export function planTimelineEvent(
  toolName: string,
  state: string,
  output: Record<string, unknown> | null
): PlanEvent | null {
  if (toolName !== "plan_mission" || state !== "output-available") return null;
  if (output?.planChange !== "steps") return null;
  const plan = parseSessionPlan(output.plan);
  if (!plan) return null;
  return {
    kind: "plan",
    label: "PLAN",
    time: "now",
    body: plan.title,
    steps: plan.steps.map((step, index) => ({
      n: String(index + 1),
      text: step.text,
      state: PLAN_STEP_STATE_LABELS[step.state],
      color: "",
    })),
    planApproved: plan.approvedAt !== null,
  };
}

/**
 * Approval is offered once the saved mode is known to be Plan, there is a plan
 * to approve, and the operator has no unsaved edits open: approving then would
 * use the saved steps while the edits still claimed to be the plan. It also
 * waits for the running turn and any save in flight, so the "Proceed"
 * instruction is not sent mid-stream and a double click cannot approve twice.
 */
export function canApprovePlan({
  status,
  mode,
  plan,
  drafting,
  pending,
  saving,
}: {
  status: "loading" | "ready" | "error";
  mode: ControlSessionMode;
  plan: SessionPlan | null;
  drafting: boolean;
  pending: boolean;
  saving: boolean;
}) {
  return (
    status === "ready" &&
    mode === "plan" &&
    Boolean(plan?.steps.length) &&
    !drafting &&
    !pending &&
    !saving
  );
}

/** Only the latest plan card offers approval, and only while it is open. */
export function markApprovablePlan(
  events: TimelineEvent[],
  approvable: boolean
): TimelineEvent[] {
  const latest = events.findLastIndex((event) => event.kind === "plan");
  if (latest === -1 || !approvable) return events;
  return events.map((event, index) =>
    index === latest && event.kind === "plan"
      ? { ...event, approvable: true }
      : event
  );
}

/**
 * The route's own reason for a rejected edit (an overlong step, nothing to
 * approve) tells the operator what to change; anything else keeps the
 * generic sentence.
 */
export function planUpdateError(error: unknown, fallback: string) {
  if (!(error instanceof ClientFetchError)) return fallback;
  return error.status === 400 || error.status === 409
    ? error.message
    : fallback;
}
