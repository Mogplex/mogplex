import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import { isUuid } from "@/lib/uuid";
import {
  applyOperatorSteps,
  approveSessionPlan,
  isControlSessionMode,
  isPlanStepState,
  MAX_PLAN_STEP_TEXT_LENGTH,
  type ControlSessionMode,
  type PlanStepInput,
} from "@/lib/control/session-plan";
import {
  loadControlSessionPlanState,
  saveControlSessionPlanState,
} from "@/lib/control/session-plan-store";

type PlanRouteDeps = {
  requireUserId: () => Promise<string | Response>;
  load: (input: {
    userId: string;
    sessionId: string;
  }) => ReturnType<typeof loadControlSessionPlanState>;
  save: (
    input: Parameters<typeof saveControlSessionPlanState>[0]
  ) => ReturnType<typeof saveControlSessionPlanState>;
  now: () => string;
  newId: () => string;
};

const defaultDeps: PlanRouteDeps = {
  requireUserId,
  load: (input) => loadControlSessionPlanState(input),
  save: (input) => saveControlSessionPlanState(input),
  now: () => new Date().toISOString(),
  newId: () => randomUUID(),
};

type PlanUpdate = {
  sessionId: string;
  mode?: ControlSessionMode;
  steps?: PlanStepInput[];
  approve: boolean;
};

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

const MALFORMED_STEPS = "Each step needs text and a known state.";
const LONG_STEP = `Each step can have up to ${MAX_PLAN_STEP_TEXT_LENGTH} characters.`;

type ParsedSteps =
  | { ok: true; steps: PlanStepInput[] }
  | { ok: false; error: string };

function parseSteps(value: unknown): ParsedSteps {
  if (!Array.isArray(value)) return { ok: false, error: MALFORMED_STEPS };
  const steps: PlanStepInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object")
      return { ok: false, error: MALFORMED_STEPS };
    const { id, text, state } = item as Record<string, unknown>;
    if (
      (id !== undefined && typeof id !== "string") ||
      typeof text !== "string" ||
      (state !== undefined && !isPlanStepState(state))
    )
      return { ok: false, error: MALFORMED_STEPS };
    // Measured as stored: surrounding whitespace is trimmed on save.
    if (text.trim().length > MAX_PLAN_STEP_TEXT_LENGTH)
      return { ok: false, error: LONG_STEP };
    steps.push({ id, text, state });
  }
  return { ok: true, steps };
}

type ParsedUpdate =
  | { ok: true; update: PlanUpdate }
  | { ok: false; error: string };

function invalid(error: string): ParsedUpdate {
  return { ok: false, error };
}

function parseUpdate(body: unknown): ParsedUpdate {
  if (!body || typeof body !== "object") return invalid("Invalid plan update.");
  const raw = body as Record<string, unknown>;
  if (typeof raw.sessionId !== "string" || !isUuid(raw.sessionId))
    return invalid("Missing session.");
  if (raw.mode !== undefined && !isControlSessionMode(raw.mode))
    return invalid("Mode must be plan or run.");
  const parsedSteps =
    raw.steps === undefined ? undefined : parseSteps(raw.steps);
  if (parsedSteps && !parsedSteps.ok) return invalid(parsedSteps.error);
  const steps = parsedSteps?.steps;
  const approve = raw.approve === true;
  if (!raw.mode && !steps && !approve) return invalid("Nothing to update.");
  return {
    ok: true,
    update: { sessionId: raw.sessionId, mode: raw.mode, steps, approve },
  };
}

/** GET reads and PUT changes a Control session's Plan/Build mode and plan. */
export function createControlPlanHandlers(
  overrides: Partial<PlanRouteDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };

  async function GET(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;
    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId || !isUuid(sessionId)) return badRequest("Missing session.");
    const state = await deps.load({ userId, sessionId });
    if (!state)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(state);
  }

  async function PUT(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;
    const body: unknown = await request.json().catch(() => null);
    const parsed = parseUpdate(body);
    if (!parsed.ok) return badRequest(parsed.error);
    const { update } = parsed;
    const { sessionId } = update;
    const current = await deps.load({ userId, sessionId });
    if (!current)
      return NextResponse.json({ error: "Not found" }, { status: 404 });

    let plan = current.plan;
    if (update.steps)
      plan = applyOperatorSteps(plan, update.steps, deps.now(), deps.newId);
    if (update.approve && !plan?.steps.length) {
      return NextResponse.json(
        { error: "There is no saved plan to approve yet." },
        { status: 409 }
      );
    }
    if (update.approve && plan) plan = approveSessionPlan(plan, deps.now());
    const saved = await deps.save({
      userId,
      sessionId,
      mode: update.approve ? "run" : update.mode,
      ...(plan === current.plan ? {} : { plan }),
    });
    if (!saved)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(saved);
  }

  return { GET, PUT };
}

const handlers = createControlPlanHandlers();
export const GET = handlers.GET;
export const PUT = handlers.PUT;
