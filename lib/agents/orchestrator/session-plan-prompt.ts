import type { SessionPlan } from "@/lib/control/session-plan";

/** Control-intent guidance for a session in Plan mode. */
export const PLAN_MODE_INSTRUCTIONS =
  'The operator turned on Plan mode. Research with read tools and read-only shell commands (for example ls, cat, grep, git status, git diff, git log), then save the plan with plan_mission `steps`: an ordered list of concrete steps, each pending. Summarize it briefly and stop. Do not edit files, run mutating commands, start sandboxes, spawn workers, send plan_mission tasks, or call connection tools: those calls return a Plan mode refusal. The operator may edit the plan; their saved version appears in <session-plan> on the next turn. When they choose "Approve plan and build", the session switches to Build and you receive "Plan approved. Proceed."';

/**
 * The saved session plan, shown at the start of every turn. An operator edit
 * replaces the agent's earlier plan; either way the agent keeps step states
 * current through plan_mission.
 */
export function buildSessionPlanBlock(plan: SessionPlan | null | undefined) {
  if (!plan || plan.steps.length === 0) return "";
  const heading =
    plan.editedBy === "operator"
      ? "This is the operator-edited plan. It replaces your earlier plan: follow its order and wording, and do not restore steps the operator removed."
      : "Your saved plan for this session.";
  const steps = plan.steps
    .map(
      (step, index) =>
        `${index + 1}. [${step.state}] ${step.text} (id: ${step.id})`
    )
    .join("\n");
  return `
<session-plan>
${heading}
Title: ${plan.title}
${steps}
Keep it current: when a step starts, finishes, or is skipped, call plan_mission with the objective and the full steps list, keeping each id and updating its state (pending, in_progress, done, skipped). Change step text or order only when the work requires it, and say why.
</session-plan>
`;
}
