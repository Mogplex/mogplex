import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { redactSecretsInValue } from "@/lib/ai-telemetry";
import {
  applyAgentPlan,
  isControlSessionMode,
  parseSessionPlan,
  type ControlSessionMode,
  type ControlSessionPlanState,
  type PlanStepInput,
  type SessionPlan,
} from "./session-plan";

export type { ControlSessionPlanState } from "./session-plan";

type PlanRow = { control_mode: unknown; plan: unknown };

const PLAN_COLUMNS = "control_mode, plan";

function toState(row: PlanRow): ControlSessionPlanState {
  return {
    mode: isControlSessionMode(row.control_mode) ? row.control_mode : "run",
    plan: parseSessionPlan(row.plan),
  };
}

/** Null when the session does not exist or belongs to someone else. */
export async function loadControlSessionPlanState(
  input: { userId: string; sessionId: string },
  client = supabaseAdmin
): Promise<ControlSessionPlanState | null> {
  const { data, error } = await client
    .from("control_sessions")
    .select(PLAN_COLUMNS)
    .eq("id", input.sessionId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toState(data as PlanRow) : null;
}

/** Writes only the fields given. Null when the session is not the user's. */
export async function saveControlSessionPlanState(
  input: {
    userId: string;
    sessionId: string;
    mode?: ControlSessionMode;
    plan?: SessionPlan | null;
  },
  client = supabaseAdmin
): Promise<ControlSessionPlanState | null> {
  const fields: Record<string, unknown> = {};
  if (input.mode) fields.control_mode = input.mode;
  if (input.plan !== undefined)
    fields.plan = input.plan ? redactSecretsInValue(input.plan) : null;
  const { data, error } = await client
    .from("control_sessions")
    .update(fields)
    .eq("id", input.sessionId)
    .eq("user_id", input.userId)
    .select(PLAN_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toState(data as PlanRow) : null;
}

export type SaveAgentSessionPlanDeps = {
  load: typeof loadControlSessionPlanState;
  save: typeof saveControlSessionPlanState;
  now: () => string;
  newId: () => string;
};

const defaultDeps: SaveAgentSessionPlanDeps = {
  load: (input) => loadControlSessionPlanState(input),
  save: (input) => saveControlSessionPlanState(input),
  now: () => new Date().toISOString(),
  newId: () => randomUUID(),
};

/** The agent's plan_mission `steps`, merged onto the saved plan. */
export async function saveAgentSessionPlan(
  input: {
    userId: string;
    sessionId: string;
    title: string;
    steps: PlanStepInput[];
  },
  overrides: Partial<SaveAgentSessionPlanDeps> = {}
): Promise<{ plan: SessionPlan; change: "steps" | "states" } | null> {
  const deps = { ...defaultDeps, ...overrides };
  const current = await deps.load({
    userId: input.userId,
    sessionId: input.sessionId,
  });
  if (!current) return null;
  const result = applyAgentPlan(
    current.plan,
    { title: input.title, steps: input.steps },
    deps.now(),
    deps.newId
  );
  const saved = await deps.save({
    userId: input.userId,
    sessionId: input.sessionId,
    plan: result.plan,
  });
  if (!saved?.plan) return null;
  return { plan: saved.plan, change: result.change };
}
