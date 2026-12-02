import { getToolOrDynamicToolName, isToolUIPart, type UIMessage } from "ai";
import { controlToolOutcome } from "./tool-outcome";

/**
 * The session plan: the ordered steps the operator reviews in the Plan panel.
 * The agent writes it through plan_mission `steps`; the operator edits it in
 * the panel. Both land in control_sessions.plan, and the agent sees the saved
 * copy at the start of every turn.
 */

export const CONTROL_SESSION_MODES = ["plan", "run"] as const;
/** "run" is shown as Build. */
export type ControlSessionMode = (typeof CONTROL_SESSION_MODES)[number];

export const PLAN_STEP_STATES = [
  "pending",
  "in_progress",
  "done",
  "skipped",
] as const;
export type PlanStepState = (typeof PLAN_STEP_STATES)[number];

export const MAX_PLAN_STEP_TEXT_LENGTH = 2000;
export const MAX_PLAN_TITLE_LENGTH = 500;

export type SessionPlanStep = {
  id: string;
  text: string;
  state: PlanStepState;
};

export type SessionPlan = {
  title: string;
  steps: SessionPlanStep[];
  editedBy: "agent" | "operator";
  updatedAt: string;
  approvedAt: string | null;
};

/** Plan/Build mode and the saved plan, read from the session row. */
export type ControlSessionPlanState = {
  mode: ControlSessionMode;
  plan: SessionPlan | null;
};

export type PlanStepInput = {
  id?: string;
  text: string;
  state?: PlanStepState;
};

const STEP_STATE_SET: ReadonlySet<string> = new Set(PLAN_STEP_STATES);

export function isControlSessionMode(
  value: unknown
): value is ControlSessionMode {
  return value === "plan" || value === "run";
}

/**
 * The mode a new session is created in. Absent means the default (Build);
 * anything else that is not a known mode is refused.
 */
export function parseNewSessionMode(
  value: unknown
): { ok: true; value: ControlSessionMode | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: null };
  return isControlSessionMode(value) ? { ok: true, value } : { ok: false };
}

export function isPlanStepState(value: unknown): value is PlanStepState {
  return typeof value === "string" && STEP_STATE_SET.has(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseStep(value: unknown): SessionPlanStep | null {
  const step = asRecord(value);
  if (
    typeof step?.id !== "string" ||
    !step.id ||
    typeof step.text !== "string" ||
    !isPlanStepState(step.state)
  )
    return null;
  return { id: step.id, text: step.text, state: step.state };
}

/** Narrow a stored or streamed plan; anything malformed reads as no plan. */
export function parseSessionPlan(value: unknown): SessionPlan | null {
  const plan = asRecord(value);
  if (
    !plan ||
    typeof plan.title !== "string" ||
    !Array.isArray(plan.steps) ||
    (plan.editedBy !== "agent" && plan.editedBy !== "operator") ||
    typeof plan.updatedAt !== "string" ||
    (plan.approvedAt !== null && typeof plan.approvedAt !== "string")
  )
    return null;
  const steps = plan.steps.map(parseStep);
  if (steps.includes(null)) return null;
  return {
    title: plan.title,
    steps: steps as SessionPlanStep[],
    editedBy: plan.editedBy,
    updatedAt: plan.updatedAt,
    approvedAt: plan.approvedAt,
  };
}

/** Trim text, drop empty steps, and give every step a unique id. */
export function normalizePlanSteps(
  steps: PlanStepInput[],
  newId: () => string
): SessionPlanStep[] {
  const seen = new Set<string>();
  const normalized: SessionPlanStep[] = [];
  for (const step of steps) {
    const text = step.text.trim().slice(0, MAX_PLAN_STEP_TEXT_LENGTH);
    if (!text) continue;
    let id = step.id?.trim() || newId();
    while (seen.has(id)) id = newId();
    seen.add(id);
    normalized.push({ id, text, state: step.state ?? "pending" });
  }
  return normalized;
}

function sameSteps(left: SessionPlanStep[], right: SessionPlanStep[]) {
  return (
    left.length === right.length &&
    left.every(
      (step, index) =>
        step.id === right[index]?.id && step.text === right[index]?.text
    )
  );
}

/**
 * The agent's plan_mission `steps` call. A call that only moves states keeps
 * the operator's authorship and approval; rewriting the steps clears both.
 */
export function applyAgentPlan(
  previous: SessionPlan | null,
  input: { title: string; steps: PlanStepInput[] },
  now: string,
  newId: () => string
): { plan: SessionPlan; change: "steps" | "states" } {
  const steps = normalizePlanSteps(input.steps, newId);
  const title =
    input.title.trim().slice(0, MAX_PLAN_TITLE_LENGTH) ||
    previous?.title ||
    "Plan";
  if (previous && sameSteps(previous.steps, steps)) {
    return {
      change: "states",
      plan: { ...previous, title, steps, updatedAt: now },
    };
  }
  return {
    change: "steps",
    plan: { title, steps, editedBy: "agent", updatedAt: now, approvedAt: null },
  };
}

/** Save the operator's edited step list. Any edit needs a fresh approval. */
export function applyOperatorSteps(
  previous: SessionPlan | null,
  steps: PlanStepInput[],
  now: string,
  newId: () => string
): SessionPlan {
  return {
    title: previous?.title || "Plan",
    steps: normalizePlanSteps(steps, newId),
    editedBy: "operator",
    updatedAt: now,
    approvedAt: null,
  };
}

export function approveSessionPlan(
  plan: SessionPlan,
  now: string
): SessionPlan {
  return { ...plan, approvedAt: now };
}

/** Done and skipped steps both count as finished. */
export function planProgress(plan: SessionPlan) {
  return {
    finished: plan.steps.filter(
      (step) => step.state === "done" || step.state === "skipped"
    ).length,
    total: plan.steps.length,
  };
}

export function controlModeLabel(mode: ControlSessionMode) {
  return mode === "plan" ? "Plan" : "Build";
}

export function formatModeChipLabel(
  mode: ControlSessionMode,
  plan: SessionPlan | null
) {
  const label = controlModeLabel(mode);
  if (!plan || plan.steps.length === 0) return label;
  const { finished, total } = planProgress(plan);
  return `${label} · ${finished}/${total}`;
}

export const PLAN_STEP_STATE_LABELS: Record<PlanStepState, string> = {
  pending: "Pending",
  in_progress: "In progress",
  done: "Done",
  skipped: "Skipped",
};

export function movePlanStep(
  steps: SessionPlanStep[],
  index: number,
  delta: -1 | 1
): SessionPlanStep[] {
  const target = index + delta;
  if (
    index < 0 ||
    index >= steps.length ||
    target < 0 ||
    target >= steps.length
  )
    return steps;
  const next = [...steps];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function updatePlanStepText(
  steps: SessionPlanStep[],
  id: string,
  text: string
): SessionPlanStep[] {
  return steps.map((step) => (step.id === id ? { ...step, text } : step));
}

export function addPlanStep(
  steps: SessionPlanStep[],
  id: string,
  text: string
): SessionPlanStep[] {
  return [...steps, { id, text, state: "pending" }];
}

export function removePlanStep(
  steps: SessionPlanStep[],
  id: string
): SessionPlanStep[] {
  return steps.filter((step) => step.id !== id);
}

function planToolParts(messages: UIMessage[]) {
  return messages
    .flatMap((message) => message.parts)
    .filter(
      (part) =>
        isToolUIPart(part) &&
        getToolOrDynamicToolName(part) === "plan_mission" &&
        part.state === "output-available" &&
        controlToolOutcome(part.state, part.output) === "done"
    );
}

/** Delegation plans saved before step plans existed: tasks read as steps. */
function legacyTaskPlan(part: unknown): SessionPlan | null {
  const input = asRecord(asRecord(part)?.input);
  if (!input || !Array.isArray(input.tasks)) return null;
  const steps = input.tasks.flatMap((value, index) => {
    const task = asRecord(value);
    if (typeof task?.title !== "string") return [];
    const id = typeof task.slug === "string" ? task.slug : `task-${index + 1}`;
    return [{ id, text: task.title, state: "pending" as const }];
  });
  if (steps.length === 0) return null;
  const title =
    typeof input.title === "string"
      ? input.title
      : typeof input.objective === "string"
        ? input.objective
        : "Plan";
  return { title, steps, editedBy: "agent", updatedAt: "", approvedAt: null };
}

function timestamp(plan: SessionPlan) {
  const parsed = Date.parse(plan.updatedAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * The plan the panel shows: the newer of the saved plan and the latest plan
 * streamed in this transcript, so agent updates tick before any refetch.
 */
export function resolveDisplayedPlan(
  stored: SessionPlan | null,
  messages: UIMessage[]
): SessionPlan | null {
  const parts = planToolParts(messages);
  const latest = parts.findLast(
    (part) => parseSessionPlan(asRecord(asRecord(part)?.output)?.plan) !== null
  );
  const streamed = latest
    ? parseSessionPlan(asRecord(asRecord(latest)?.output)?.plan)
    : null;
  if (stored && streamed)
    return timestamp(streamed) > timestamp(stored) ? streamed : stored;
  if (stored || streamed) return stored ?? streamed;
  const legacy = parts.findLast((part) => legacyTaskPlan(part) !== null);
  return legacy ? legacyTaskPlan(legacy) : null;
}
