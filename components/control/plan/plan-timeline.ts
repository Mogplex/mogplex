import {
  parseSessionPlan,
  PLAN_STEP_STATE_LABELS,
  type ControlSessionMode,
} from "@/lib/control/session-plan";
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

/** Only the latest plan card offers approval, and only in Plan mode. */
export function markApprovablePlan(
  events: TimelineEvent[],
  mode: ControlSessionMode
): TimelineEvent[] {
  const latest = events.findLastIndex((event) => event.kind === "plan");
  if (latest === -1 || mode !== "plan") return events;
  return events.map((event, index) =>
    index === latest && event.kind === "plan"
      ? { ...event, approvable: true }
      : event
  );
}
