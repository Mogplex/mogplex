import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSandboxServiceRouteAuth,
  loadSandboxExecRouteModule,
} from "./sandbox-service-route-test-harness";

// Every route here reads fields from its JSON body. A body of `null`, an array
// or a primitive must get a 400, not reach a property access and become a 500
// (MOGPLEX-1S, 1V, 1T, 1R, 1Q, 1P were this crash on other routes).

const NON_OBJECT_ERROR = { error: "Request body must be a JSON object." };
const CRON_SECRET = "json-object-body-cron-secret";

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

type RouteCase = {
  route: string;
  send: (body: string) => Promise<Response>;
};

const routeCases: RouteCase[] = [
  {
    route: "POST /api/repos",
    send: async (body) => {
      setTestEnv();
      const { createReposPostHandler } =
        await import("../../app/api/repos/route");
      return createReposPostHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "PATCH /api/repos",
    send: async (body) => {
      setTestEnv();
      const { createReposPatchHandler } =
        await import("../../app/api/repos/route");
      return createReposPatchHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "PUT /api/assignments",
    send: async (body) => {
      setTestEnv();
      const { createAssignmentsPutHandler } =
        await import("../../app/api/assignments/route");
      return createAssignmentsPutHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "POST /api/agents/generate",
    send: async (body) => {
      setTestEnv();
      const { createAgentGeneratePostHandler } =
        await import("../../app/api/agents/generate/route");
      return createAgentGeneratePostHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "POST /api/agent/review",
    send: async (body) => {
      setTestEnv();
      const { createAgentReviewPostHandler } =
        await import("../../app/api/agent/review/route");
      return withCronSecret(() =>
        createAgentReviewPostHandler()(
          jsonRequest(body, { Authorization: `Bearer ${CRON_SECRET}` })
        )
      );
    },
  },
  {
    route: "POST /api/jobs/process",
    send: async (body) => {
      setTestEnv();
      const { createJobsProcessPostHandler } =
        await import("../../app/api/jobs/process/route");
      return withCronSecret(() =>
        createJobsProcessPostHandler()(
          jsonRequest(body, { Authorization: `Bearer ${CRON_SECRET}` })
        )
      );
    },
  },
  {
    route: "POST /api/workspaces",
    send: async (body) => {
      setTestEnv();
      const { createWorkspacesPostHandler } =
        await import("../../app/api/workspaces/route");
      return createWorkspacesPostHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "PATCH /api/workspaces/[id]",
    send: async (body) => {
      setTestEnv();
      const { createWorkspacePatchHandler } =
        await import("../../app/api/workspaces/[id]/route");
      return createWorkspacePatchHandler({
        requireUserId,
        getWorkspaceForScope: (async () => ({ id: "id-1" })) as never,
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/workspaces/[id]/repos",
    send: async (body) => {
      setTestEnv();
      const { createWorkspaceRepoPostHandler } =
        await import("../../app/api/workspaces/[id]/repos/route");
      return createWorkspaceRepoPostHandler({
        requireUserId,
        getWorkspaceForScope: async () => ({ id: "id-1", name: "Workspace" }),
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "PUT /api/sandbox/[id]/files",
    send: async (body) => {
      setTestEnv();
      const { createSandboxFilePutHandler } =
        await import("../../app/api/sandbox/[id]/files/route");
      return createSandboxFilePutHandler()(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/sandbox/[id]/files",
    send: async (body) => {
      setTestEnv();
      const { POST } = await import("../../app/api/sandbox/[id]/files/route");
      return POST(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/sandbox/[id]/exec",
    send: async (body) => {
      const { createSandboxExecPostHandler } =
        await loadSandboxExecRouteModule();
      return createSandboxExecPostHandler({
        getSandboxServiceCredentials: async () =>
          buildSandboxServiceRouteAuth(),
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/flows",
    send: async (body) => {
      setTestEnv();
      const { createFlowsPostHandler } =
        await import("../../app/api/flows/route");
      return createFlowsPostHandler({ requireUserId })(jsonRequest(body));
    },
  },
  {
    route: "POST /api/flows/templates",
    send: async (body) => {
      setTestEnv();
      const { createFlowTemplatesPostHandler } =
        await import("../../app/api/flows/templates/route");
      return createFlowTemplatesPostHandler({ requireUserId })(
        jsonRequest(body)
      );
    },
  },
  {
    route: "PUT /api/flows/[id]",
    send: async (body) => {
      setTestEnv();
      const { createFlowPutHandler } =
        await import("../../app/api/flows/[id]/route");
      return createFlowPutHandler({
        requireUserId,
        loadOwnedFlow: (async () => ({ id: "id-1" })) as never,
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/flows/[id]/assistant",
    send: async (body) => {
      setTestEnv();
      const { createFlowAssistantPostHandler } =
        await import("../../app/api/flows/[id]/assistant/route");
      return createFlowAssistantPostHandler({
        requireUserId,
        loadOwnedFlow: (async () => ({ id: "id-1" })) as never,
      })(jsonRequest(body), idParams);
    },
  },
  {
    route: "POST /api/control/chat",
    send: async (body) => {
      setTestEnv();
      const { runAuthorizedControlChat } =
        await import("../../lib/control/chat/authorized-request");
      return runAuthorizedControlChat(jsonRequest(body), "user-1", {
        onCompletion: () => {},
      });
    },
  },
];

async function withCronSecret(callback: () => Promise<Response>) {
  const original = process.env.CRON_SECRET;
  process.env.CRON_SECRET = CRON_SECRET;
  try {
    return await callback();
  } finally {
    if (original === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = original;
    }
  }
}

for (const { route, send } of routeCases) {
  for (const body of ["null", "[]", '"text"', "7"]) {
    test(`${route} should return 400 when the JSON body is ${body}`, async () => {
      const response = await send(body);
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), NON_OBJECT_ERROR);
    });
  }
}
