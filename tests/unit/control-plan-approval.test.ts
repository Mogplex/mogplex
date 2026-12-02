import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createElement } from "react";
import type {
  ControlSessionMode,
  SessionPlan,
} from "../../lib/control/session-plan";
import { installControlHookDom } from "../support/control-hook-dom";

/**
 * Unmount before the DOM goes. React's scheduler may still hold a render task
 * queued with setImmediate; let it run while the window exists.
 */
async function unmountAll() {
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  await new Promise((resolve) => setImmediate(resolve));
}

/** SWR decides at import whether it runs in a browser, so load after the DOM. */
async function loadPlanModules() {
  const [hook, panel] = await Promise.all([
    import("../../components/control/plan/use-control-session-plan"),
    import("../../components/control/plan/plan-panel"),
  ]);
  return { ...hook, TaskPlan: panel.TaskPlan };
}

const PLAN: SessionPlan = {
  title: "Ship onboarding",
  steps: [{ id: "a", text: "Read the flow", state: "pending" }],
  editedBy: "agent",
  updatedAt: "2026-12-01T10:00:00.000Z",
  approvedAt: null,
};

type PlanRequest = { method: string; resolve: (response: Response) => void };

/** A plan route that answers reads at once and holds writes until told. */
function installPlanRoute(mode: ControlSessionMode) {
  const writes: PlanRequest[] = [];
  const reads = { count: 0 };
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      reads.count += 1;
      return Response.json({ mode, plan: PLAN });
    }
    return new Promise<Response>((resolve) => writes.push({ method, resolve }));
  }) as typeof fetch;
  return { writes, reads, restore: () => (globalThis.fetch = original) };
}

async function renderPlanHook(pending: boolean) {
  const { renderHook, waitFor } = await import("@testing-library/react");
  const { useControlSessionPlan } = await loadPlanModules();
  const sent: string[] = [];
  // A fresh session per test keeps SWR's shared cache from leaking state.
  const sessionId = randomUUID();
  const view = renderHook(
    (props: { pending: boolean }) =>
      useControlSessionPlan({
        sessionId,
        messages: [],
        pending: props.pending,
        send: async (text) => {
          sent.push(text);
          return true;
        },
      }),
    { initialProps: { pending } }
  );
  await waitFor(() => assert.equal(view.result.current.mode, "plan"));
  return { view, sent };
}

const APPROVED = { ...PLAN, approvedAt: "2026-12-01T10:05:00.000Z" };

test("approving twice before the first save settles sends one approval and one instruction", async () => {
  const cleanup = installControlHookDom();
  const route = installPlanRoute("plan");
  const { act } = await import("@testing-library/react");
  try {
    const { view, sent } = await renderPlanHook(false);
    const { approve } = view.result.current;
    let calls: Promise<boolean>[] = [];
    act(() => {
      calls = [approve(), approve()];
    });
    assert.equal(route.writes.length, 1);
    await act(async () => {
      for (const write of route.writes)
        write.resolve(Response.json({ mode: "run", plan: APPROVED }));
    });
    assert.deepEqual(await Promise.all(calls), [true, false]);
    const { PLAN_APPROVED_INSTRUCTION } = await loadPlanModules();
    assert.deepEqual(sent, [PLAN_APPROVED_INSTRUCTION]);
  } finally {
    await unmountAll();
    route.restore();
    cleanup();
  }
});

test("approving while a turn is running saves nothing and sends nothing", async () => {
  const cleanup = installControlHookDom();
  const route = installPlanRoute("plan");
  const { act } = await import("@testing-library/react");
  try {
    const { view, sent } = await renderPlanHook(true);
    let call: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      call = view.result.current.approve();
    });
    assert.equal(route.writes.length, 0);
    await act(async () => {
      for (const write of route.writes)
        write.resolve(Response.json({ mode: "run", plan: APPROVED }));
    });
    assert.equal(await call, false);
    assert.deepEqual(sent, []);
  } finally {
    await unmountAll();
    route.restore();
    cleanup();
  }
});

test("a rejected approval shows an error, sends nothing, and lets the operator try again", async () => {
  const cleanup = installControlHookDom();
  const route = installPlanRoute("plan");
  const { act } = await import("@testing-library/react");
  try {
    const { view, sent } = await renderPlanHook(false);
    let call: Promise<boolean> = Promise.resolve(true);
    act(() => {
      call = view.result.current.approve();
    });
    await act(async () =>
      route.writes[0].resolve(
        Response.json({ error: "Database unavailable" }, { status: 500 })
      )
    );
    assert.equal(await call, false);
    assert.equal(
      view.result.current.error,
      "Could not approve the plan. Try again."
    );
    assert.deepEqual(sent, []);
    act(() => {
      call = view.result.current.approve();
    });
    assert.equal(route.writes.length, 2);
    await act(async () =>
      route.writes[1].resolve(Response.json({ mode: "run", plan: APPROVED }))
    );
    assert.equal(await call, true);
    assert.equal(sent.length, 1);
  } finally {
    await unmountAll();
    route.restore();
    cleanup();
  }
});

async function loadPanelHarness() {
  const { TaskPlan, useControlSessionPlan } = await loadPlanModules();
  const sessionId = randomUUID();
  return function PlanPanelHarness({ pending }: { pending: boolean }) {
    const controller = useControlSessionPlan({
      sessionId,
      messages: [],
      pending,
      send: async () => true,
    });
    return createElement(TaskPlan, { messages: [], controller });
  };
}

const APPROVE_HINT = "You can approve once the agent stops working.";

test("the Plan panel says approval waits for the running turn in Plan mode", async () => {
  const cleanup = installControlHookDom();
  const route = installPlanRoute("plan");
  const { render, waitFor } = await import("@testing-library/react");
  const PlanPanelHarness = await loadPanelHarness();
  try {
    const view = render(createElement(PlanPanelHarness, { pending: true }));
    await waitFor(() => assert.ok(view.getByText("Read the flow")));
    assert.ok(view.getByText(APPROVE_HINT));
    assert.equal(
      view.queryByRole("button", { name: "Approve plan and build" }),
      null
    );
    view.rerender(createElement(PlanPanelHarness, { pending: false }));
    // The turn ending rereads the saved plan; let that read land first.
    await waitFor(() => assert.equal(route.reads.count, 2));
    assert.equal(view.queryByText(APPROVE_HINT), null);
    assert.ok(view.getByRole("button", { name: "Approve plan and build" }));
  } finally {
    await unmountAll();
    route.restore();
    cleanup();
  }
});

test("the Plan panel does not promise approval in Build mode", async () => {
  const cleanup = installControlHookDom();
  const route = installPlanRoute("run");
  const { render, waitFor } = await import("@testing-library/react");
  const PlanPanelHarness = await loadPanelHarness();
  try {
    const view = render(createElement(PlanPanelHarness, { pending: true }));
    await waitFor(() => assert.ok(view.getByText("Read the flow")));
    assert.ok(
      view.getByText("You can edit the plan when the agent is not working.")
    );
    assert.equal(view.queryByText(APPROVE_HINT), null);
  } finally {
    await unmountAll();
    route.restore();
    cleanup();
  }
});
