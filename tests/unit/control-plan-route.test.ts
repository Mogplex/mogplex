import assert from "node:assert/strict";
import test from "node:test";
import type { SessionPlan } from "../../lib/control/session-plan";
import type { ControlSessionPlanState } from "../../lib/control/session-plan-store";

const SESSION_ID = "11111111-2222-4333-8444-555555555555";
const NOW = "2026-12-01T12:00:00.000Z";

async function loadRoute() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("../../app/api/control/plan/route");
}

function buildPlan(overrides: Partial<SessionPlan> = {}): SessionPlan {
  return {
    title: "Ship onboarding",
    steps: [
      { id: "a", text: "Read the flow", state: "done" },
      { id: "b", text: "Edit the page", state: "pending" },
    ],
    editedBy: "agent",
    updatedAt: "2026-12-01T10:00:00.000Z",
    approvedAt: null,
    ...overrides,
  };
}

function memoryStore(initial: ControlSessionPlanState | null) {
  let state = initial;
  const saves: unknown[] = [];
  return {
    saves,
    current: () => state,
    load: async () => state,
    save: async (input: {
      mode?: ControlSessionPlanState["mode"];
      plan?: SessionPlan | null;
    }) => {
      saves.push(input);
      if (!state) return null;
      state = {
        mode: input.mode ?? state.mode,
        plan: input.plan === undefined ? state.plan : input.plan,
      };
      return state;
    },
  };
}

function put(body: unknown) {
  return new Request("https://app.mogplex.com/api/control/plan", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("GET returns the session's mode and saved plan", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "plan", plan: buildPlan() });
  const { GET } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
  });
  const response = await GET(
    new Request(
      `https://app.mogplex.com/api/control/plan?sessionId=${SESSION_ID}`
    )
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    mode: "plan",
    plan: buildPlan(),
  });
});

test("GET hides sessions the user does not own", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const { GET } = createControlPlanHandlers({
    requireUserId: async () => "user-2",
    ...memoryStore(null),
  });
  const response = await GET(
    new Request(
      `https://app.mogplex.com/api/control/plan?sessionId=${SESSION_ID}`
    )
  );
  assert.equal(response.status, 404);
});

test("requests without a signed-in user are refused before any read", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "run", plan: null });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () =>
      Response.json({ error: "Unauthorized" }, { status: 401 }),
    ...store,
  });
  const response = await PUT(put({ sessionId: SESSION_ID, mode: "plan" }));
  assert.equal(response.status, 401);
  assert.deepEqual(store.saves, []);
});

test("PUT rejects unknown modes and malformed steps", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "run", plan: null });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
  });
  for (const body of [
    { sessionId: SESSION_ID, mode: "build" },
    { sessionId: SESSION_ID, steps: [{ id: "a", text: 4 }] },
    { sessionId: SESSION_ID, steps: [{ id: "a", text: "x", state: "begun" }] },
    { sessionId: "not-a-uuid", mode: "plan" },
    { sessionId: SESSION_ID },
  ]) {
    const response = await PUT(put(body));
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(store.saves, []);
});

test("PUT names the length limit for an overlong step, measured after trimming", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "plan", plan: buildPlan() });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
  });
  const tooLong = await PUT(
    put({ sessionId: SESSION_ID, steps: [{ id: "a", text: "x".repeat(2001) }] })
  );
  assert.equal(tooLong.status, 400);
  assert.deepEqual(await tooLong.json(), {
    error: "Each step can have up to 2000 characters.",
  });
  assert.deepEqual(store.saves, []);

  const padded = await PUT(
    put({
      sessionId: SESSION_ID,
      steps: [{ id: "a", text: `  ${"x".repeat(2000)}  ` }],
    })
  );
  assert.equal(padded.status, 200);
});

test("PUT saves operator edits as the operator-edited plan", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "plan", plan: buildPlan() });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
    now: () => NOW,
  });
  const response = await PUT(
    put({
      sessionId: SESSION_ID,
      steps: [
        { id: "b", text: "Edit the hero", state: "pending" },
        { id: "new", text: "Run tests" },
      ],
    })
  );
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).plan, {
    title: "Ship onboarding",
    steps: [
      { id: "b", text: "Edit the hero", state: "pending" },
      { id: "new", text: "Run tests", state: "pending" },
    ],
    editedBy: "operator",
    updatedAt: NOW,
    approvedAt: null,
  });
});

test("PUT approve switches the session to Build and stamps the plan", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "plan", plan: buildPlan() });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
    now: () => NOW,
  });
  const response = await PUT(put({ sessionId: SESSION_ID, approve: true }));
  assert.equal(response.status, 200);
  assert.deepEqual(store.current(), {
    mode: "run",
    plan: buildPlan({ approvedAt: NOW }),
  });
});

test("PUT approve without a saved plan is refused", async () => {
  const { createControlPlanHandlers } = await loadRoute();
  const store = memoryStore({ mode: "plan", plan: null });
  const { PUT } = createControlPlanHandlers({
    requireUserId: async () => "user-1",
    ...store,
  });
  const response = await PUT(put({ sessionId: SESSION_ID, approve: true }));
  assert.equal(response.status, 409);
  assert.equal(store.current()?.mode, "plan");
});
