import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { launchSiblingLane } from "../../components/control/parallel/launch-lanes";
import type { SiblingLaneInput } from "../../components/control/parallel/launch-lanes";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Call = { url: string; method: string; body: Record<string, unknown> };

/** Records every request; the session create answers with a new lane. */
function stubNetwork() {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ url, method: init?.method ?? "GET", body });
    if (url === "/api/control/sessions")
      return Response.json({ id: "lane-2", title: "Lane", messages: [] });
    return new Response("", { status: 200 });
  }) as typeof fetch;
  return calls;
}

function lane(mode: SiblingLaneInput["mode"]): SiblingLaneInput {
  return {
    lane: 2,
    groupId: "group-1",
    title: "Lane",
    project: "acme/widgets",
    repoId: "repo-1",
    text: "Add dark mode",
    model: "openai/gpt-5",
    permissions: "Approve Edits",
    mode,
    files: [],
  };
}

test("a Plan lane is created in Plan mode and its first turn asks for a plan", async () => {
  const calls = stubNetwork();
  const result = await launchSiblingLane(lane("plan"));
  assert.equal(result.ok, true);
  assert.deepEqual(
    calls.map((call) => call.url),
    ["/api/control/sessions", "/api/control/chat"]
  );
  assert.equal(calls[0]?.body.control_mode, "plan");
  assert.equal(calls[1]?.body.mode, "plan");
  assert.equal(calls[1]?.body.scope, "PLAN ONLY");
});

test("a Build lane is created without a mode and starts in Build", async () => {
  const calls = stubNetwork();
  await launchSiblingLane(lane("run"));
  assert.equal("control_mode" in (calls[0]?.body ?? {}), false);
  assert.equal(calls[1]?.body.mode, "run");
  assert.equal(calls[1]?.body.scope, "IMPLEMENT");
});
