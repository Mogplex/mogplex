import assert from "node:assert/strict";
import test from "node:test";
import type { Flow, FlowGraph } from "../../lib/types";
import { buildSandboxServiceRouteAuth } from "./sandbox-service-route-test-harness";
import { loadSandboxHarnessRouteModule } from "./helpers/sandbox-harness-route-fixtures";

// Routes that read their body with `request.json()` directly. A body of
// `null`, an array or a primitive must get a 400 in the route's own error
// shape, not reach a property access and become a 500.

const MESSAGE = "Request body must be a JSON object.";
const PLAIN_ERROR = { error: MESSAGE };
const MOGPLEX_API_ERROR = {
  ok: false,
  error: { code: "BAD_REQUEST", message: MESSAGE },
};

function setTestEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
}

function jsonRequest(body: string, headers: HeadersInit = {}) {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}

const idParams = { params: Promise.resolve({ id: "id-1" }) };
const requireUserId = async () => "user-1";
const apiKeyAuth = async () => ({
  ok: true as const,
  auth: { userId: "user-1", keyId: "key-1", scopes: ["read", "write"] },
});
const bearer = { authorization: "Bearer mog_valid" };

const graph: FlowGraph = {
  nodes: [
    {
      id: "start",
      type: "start",
      position: { x: 0, y: 0 },
      data: { label: "Webhook", event: "webhook", filter: { scope: "all" } },
    },
  ],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};
const activeFlow = {
  id: "id-1",
  status: "active",
  published_version: { graph },
} as unknown as Flow;

type RouteCase = {
  route: string;
  expected: unknown;
  /** Set where a `null` body already got a 400 before this change. */
  nullExpected?: unknown;
  send: (body: string) => Promise<Response>;
};

const routeCases: RouteCase[] = [
  {
    route: "POST /api/control/worktrees",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createControlWorktreesPostHandler } =
        await import("../../app/api/control/worktrees/route");
      return createControlWorktreesPostHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/control/sessions",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createControlSessionsPostHandler } =
        await import("../../app/api/control/sessions/route");
      return createControlSessionsPostHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/flows/[id]/test-trigger",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createFlowTestTriggerPostHandler } =
        await import("../../app/api/flows/[id]/test-trigger/route");
      return createFlowTestTriggerPostHandler({
        requireUserId,
        loadOwnedFlow: async () => activeFlow,
        dispatch: async () => {
          throw new Error("dispatch should not run for a non-object body");
        },
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/models/new-arrivals",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createNewArrivalsPostHandler } =
        await import("../../app/api/models/new-arrivals/route");
      return createNewArrivalsPostHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "PATCH /api/models/new-arrivals",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createNewArrivalsPatchHandler } =
        await import("../../app/api/models/new-arrivals/route");
      return createNewArrivalsPatchHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/sandbox/[id]/terminal/connect",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { POST } =
        await import("../../app/api/sandbox/[id]/terminal/connect/route");
      return POST(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/settings/api-keys",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createApiKeysPostHandler } =
        await import("../../app/api/settings/api-keys/route");
      return createApiKeysPostHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "PUT /api/settings/keys",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createSettingsKeysPutHandler } =
        await import("../../app/api/settings/keys/route");
      return createSettingsKeysPutHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "DELETE /api/settings/keys",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createSettingsKeysDeleteHandler } =
        await import("../../app/api/settings/keys/route");
      return createSettingsKeysDeleteHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/settings/keys/verify",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createSettingsKeysVerifyPostHandler } =
        await import("../../app/api/settings/keys/verify/route");
      return createSettingsKeysVerifyPostHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/teams/[teamId]/ownership",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createTransferOwnershipPostHandler } =
        await import("../../app/api/teams/[teamId]/ownership/route");
      return createTransferOwnershipPostHandler({
        requireProfileId: requireUserId,
        loadTeamMembershipAuth: (async () => ({
          ok: true,
          role: "owner",
        })) as never,
      })(jsonRequest(body), { params: Promise.resolve({ teamId: "team-1" }) });
    },
  },
  {
    route: "POST /api/v1/mogplex/automations",
    expected: MOGPLEX_API_ERROR,
    nullExpected: {
      ok: false,
      error: { code: "BAD_REQUEST", message: "Invalid JSON body" },
    },
    send: async (body) => {
      setTestEnv();
      const { createMogplexApiAutomationsPostHandler } =
        await import("../../app/api/v1/mogplex/automations/route");
      return createMogplexApiAutomationsPostHandler({
        resolveApiKey: apiKeyAuth,
      })(jsonRequest(body, bearer) as never);
    },
  },
  {
    route: "PUT /api/v1/mogplex/automations/[automationId]",
    expected: MOGPLEX_API_ERROR,
    nullExpected: {
      ok: false,
      error: { code: "BAD_REQUEST", message: "Invalid JSON body" },
    },
    send: async (body) => {
      setTestEnv();
      const { createMogplexApiAutomationPutHandler } =
        await import("../../app/api/v1/mogplex/automations/[automationId]/route");
      return createMogplexApiAutomationPutHandler({
        resolveApiKey: apiKeyAuth,
      })(jsonRequest(body, bearer) as never, {
        params: Promise.resolve({ automationId: "flow-1" }),
      });
    },
  },
  {
    route: "POST /api/v1/mogplex/runs",
    expected: MOGPLEX_API_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createMogplexApiRunsPostHandler } =
        await import("../../app/api/v1/mogplex/runs/route");
      return createMogplexApiRunsPostHandler({
        loadTeamKeyAccess: async () => null,
        resolveApiKey: apiKeyAuth,
        startRun: async () => {
          throw new Error("startRun should not run for a non-object body");
        },
      })(jsonRequest(body, { ...bearer, "idempotency-key": "k1" }) as never);
    },
  },
  {
    route: "POST /api/sandbox/[id]/harness",
    expected: PLAIN_ERROR,
    send: async (body) => {
      const { createSandboxHarnessPostHandler } =
        await loadSandboxHarnessRouteModule();
      return createSandboxHarnessPostHandler({
        getSandboxServiceCredentials: async () =>
          buildSandboxServiceRouteAuth(),
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/sandbox",
    expected: PLAIN_ERROR,
    send: async (body) => {
      setTestEnv();
      const { createSandboxPostHandler } =
        await import("../../lib/sandbox/collection/route");
      return createSandboxPostHandler({
        getSandboxServiceCredentials: async () =>
          buildSandboxServiceRouteAuth(),
      })(jsonRequest(body));
    },
  },
];

for (const { route, expected, nullExpected, send } of routeCases) {
  for (const body of ["null", "[]", '"text"', "7"]) {
    test(`${route} should return 400 when the JSON body is ${body}`, async () => {
      const response = await send(body);
      assert.equal(response.status, 400);
      assert.deepEqual(
        await response.json(),
        body === "null" && nullExpected ? nullExpected : expected
      );
    });
  }
}

test("POST /api/sandbox should return 400 when the body is not valid JSON", async () => {
  setTestEnv();
  const { createSandboxPostHandler } =
    await import("../../lib/sandbox/collection/route");
  const response = await createSandboxPostHandler({
    getSandboxServiceCredentials: async () => buildSandboxServiceRouteAuth(),
  })(jsonRequest("{"));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Invalid JSON body." });
});

test("POST /api/flows/[id]/test-trigger should return 400 without dispatching when the body is not valid JSON", async () => {
  setTestEnv();
  const { createFlowTestTriggerPostHandler } =
    await import("../../app/api/flows/[id]/test-trigger/route");
  let dispatched = false;
  const response = await createFlowTestTriggerPostHandler({
    requireUserId,
    loadOwnedFlow: async () => activeFlow,
    dispatch: async () => {
      dispatched = true;
      throw new Error("dispatch should not run for malformed JSON");
    },
  })(jsonRequest('{"payload":'), idParams);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Invalid JSON body." });
  assert.equal(dispatched, false);
});

test("POST /api/control/sessions should return 400 when the body is not valid JSON", async () => {
  setTestEnv();
  const { createControlSessionsPostHandler } =
    await import("../../app/api/control/sessions/route");
  const response = await createControlSessionsPostHandler({ requireUserId })(
    jsonRequest('{"title":')
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Invalid JSON body." });
});
