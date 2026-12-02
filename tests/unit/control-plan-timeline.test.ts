import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import { buildCombinedTimeline } from "../../components/control/build-combined-timeline";
import {
  canApprovePlan,
  markApprovablePlan,
} from "../../components/control/plan/plan-timeline";
import { planUpdateError } from "../../components/control/plan/use-control-session-plan";
import { ClientFetchError } from "../../lib/client-fetch";
import type { SessionPlan } from "../../lib/control/session-plan";
import type { PlanEvent } from "../../lib/control/types";

const PLAN: SessionPlan = {
  title: "Ship onboarding",
  steps: [
    { id: "a", text: "Read the flow", state: "done" },
    { id: "b", text: "Edit the page", state: "in_progress" },
  ],
  editedBy: "agent",
  updatedAt: "2026-12-01T10:00:00.000Z",
  approvedAt: null,
};

function planCall(id: string, planChange: "steps" | "states"): unknown {
  return {
    type: "tool-plan_mission",
    toolCallId: id,
    state: "output-available",
    input: { objective: PLAN.title, steps: PLAN.steps },
    output: { status: "ok", plan: PLAN, planChange },
  };
}

function assistant(parts: unknown[]): UIMessage {
  return { id: "assistant-1", role: "assistant", parts } as UIMessage;
}

test("a plan_mission call that writes steps renders a plan card with step states as text", () => {
  const events = buildCombinedTimeline(undefined, [
    assistant([planCall("plan-1", "steps")]),
  ]);
  const plan = events.find((event) => event.kind === "plan")!;
  assert.ok(plan, "expected a plan card");
  assert.equal(plan.body, "Ship onboarding");
  assert.deepEqual(
    plan.steps.map((step) => [step.n, step.text, step.state]),
    [
      ["1", "Read the flow", "Done"],
      ["2", "Edit the page", "In progress"],
    ]
  );
});

test("state-only plan updates stay compact progress rows", () => {
  const events = buildCombinedTimeline(undefined, [
    assistant([planCall("plan-2", "states")]),
  ]);
  assert.equal(
    events.some((event) => event.kind === "plan"),
    false
  );
  assert.equal(events.length, 1);
});

test("only the latest plan card offers approval, and only when approval is open", () => {
  const events = buildCombinedTimeline(undefined, [
    assistant([planCall("plan-1", "steps"), planCall("plan-3", "steps")]),
  ]);
  const inPlanMode = markApprovablePlan(events, true) as PlanEvent[];
  assert.deepEqual(
    inPlanMode.map((event) => event.approvable === true),
    [false, true]
  );
  const inBuild = markApprovablePlan(events, false) as PlanEvent[];
  assert.equal(
    inBuild.some((event) => event.approvable),
    false
  );
});

test("approval opens only in Plan mode, with saved steps and no open draft", () => {
  const ready = {
    status: "ready",
    mode: "plan",
    plan: PLAN,
    drafting: false,
    pending: false,
    saving: false,
  } as const;
  assert.equal(canApprovePlan(ready), true);
  assert.equal(canApprovePlan({ ...ready, drafting: true }), false);
  assert.equal(canApprovePlan({ ...ready, mode: "run" }), false);
  assert.equal(canApprovePlan({ ...ready, status: "loading" }), false);
  assert.equal(canApprovePlan({ ...ready, plan: null }), false);
  assert.equal(
    canApprovePlan({ ...ready, plan: { ...PLAN, steps: [] } }),
    false
  );
});

test("the plan card and panel hold back Approve while a turn runs or a save is in flight", () => {
  const ready = {
    status: "ready",
    mode: "plan",
    plan: PLAN,
    drafting: false,
    pending: false,
    saving: false,
  } as const;
  assert.equal(canApprovePlan({ ...ready, pending: true }), false);
  assert.equal(canApprovePlan({ ...ready, saving: true }), false);
});

test("a rejected plan save shows the route's reason, not the generic sentence", () => {
  const fallback = "Could not save your plan edits. Try again.";
  assert.equal(
    planUpdateError(
      new ClientFetchError("Each step can have up to 2000 characters.", 400),
      fallback
    ),
    "Each step can have up to 2000 characters."
  );
  assert.equal(
    planUpdateError(
      new ClientFetchError("There is no saved plan to approve yet.", 409),
      fallback
    ),
    "There is no saved plan to approve yet."
  );
});

test("a plan save that fails without a specific reason keeps the generic sentence", () => {
  const fallback = "Could not save your plan edits. Try again.";
  assert.equal(
    planUpdateError(new ClientFetchError("Internal error", 500), fallback),
    fallback
  );
  assert.equal(
    planUpdateError(new ClientFetchError("Not found", 404), fallback),
    fallback
  );
  assert.equal(
    planUpdateError(new TypeError("fetch failed"), fallback),
    fallback
  );
});
