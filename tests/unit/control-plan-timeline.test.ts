import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import { buildCombinedTimeline } from "../../components/control/build-combined-timeline";
import { markApprovablePlan } from "../../components/control/plan/plan-timeline";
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

test("only the latest plan card offers approval, and only in Plan mode", () => {
  const events = buildCombinedTimeline(undefined, [
    assistant([planCall("plan-1", "steps"), planCall("plan-3", "steps")]),
  ]);
  const inPlanMode = markApprovablePlan(events, "plan") as PlanEvent[];
  assert.deepEqual(
    inPlanMode.map((event) => event.approvable === true),
    [false, true]
  );
  const inBuild = markApprovablePlan(events, "run") as PlanEvent[];
  assert.equal(
    inBuild.some((event) => event.approvable),
    false
  );
});
