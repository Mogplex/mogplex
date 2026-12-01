import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import type { DecisionScope } from "../../lib/decisions/types";

async function loadRoute() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("../../lib/control/operator-command-route");
}

const SESSION = "11111111-1111-4111-8111-111111111111";
const SANDBOX = "22222222-2222-4222-8222-222222222222";
const COMMAND = "33333333-3333-4333-8333-333333333333";

type Saved = { userId: string; sessionId: string; message: UIMessage };

function sse(events: unknown[]) {
  return new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } }
  );
}

function harness(
  options: {
    user?: string | Response;
    session?: boolean;
    risky?: boolean;
    exec?: (request: Request) => Promise<Response>;
  } = {}
) {
  const saved: Saved[] = [];
  const scopes: DecisionScope[] = [];
  const execRequests: Array<{
    url: string;
    body: unknown;
    accept: string | null;
  }> = [];
  const background: Promise<unknown>[] = [];
  let clock = 1_000;
  const deps = {
    requireUserId: async () => options.user ?? "user-1",
    store: {
      loadSession: async (_userId: string, sessionId: string) =>
        options.session === false ? null : { id: sessionId, repoId: "repo-1" },
      save: async (userId: string, sessionId: string, message: UIMessage) => {
        saved.push({ userId, sessionId, message });
        return "saved" as const;
      },
    },
    exec: async (request: Request) => {
      execRequests.push({
        url: request.url,
        body: await request.clone().json(),
        accept: request.headers.get("accept"),
      });
      return (
        options.exec?.(request) ??
        sse([
          { type: "run", cmdId: "cmd" },
          { type: "log", stream: "stdout", data: "1 failing\n" },
          { type: "done", exitCode: 1, cwd: "/vercel/sandbox" },
        ])
      );
    },
    isRiskyCommand: async (_command: string, scope: DecisionScope) => {
      scopes.push(scope);
      return options.risky ?? false;
    },
    waitUntil: (work: Promise<unknown>) => {
      background.push(work);
    },
    now: () => (clock += 500),
  };
  return { deps, saved, scopes, execRequests, background };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://app.mogplex.test/api/control/commands", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const valid = {
  sessionId: SESSION,
  sandboxId: SANDBOX,
  commandId: COMMAND,
  kind: "test",
  command: "CI=1 pnpm run test",
};

test("POST should stream the sandbox output and record the finished check on the session", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness();
  const response = await createOperatorCommandPostHandler(h.deps)(post(valid));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /1 failing/);
  await Promise.all(h.background);
  assert.deepEqual(h.execRequests, [
    {
      url: `https://app.mogplex.test/api/sandbox/${SANDBOX}/exec`,
      body: { command: "CI=1 pnpm run test" },
      accept: "text/event-stream",
    },
  ]);
  assert.equal(h.saved.length, 1);
  const { message, sessionId, userId } = h.saved[0];
  assert.equal(sessionId, SESSION);
  assert.equal(userId, "user-1");
  assert.equal(message.role, "system");
  assert.equal(message.id, `operator-command-${COMMAND}`);
  const record = (
    message.metadata as { operator_command: Record<string, unknown> }
  ).operator_command;
  assert.equal(record.exitCode, 1);
  assert.equal(record.kind, "test");
  assert.equal(record.stdout, "1 failing\n");
  assert.ok((record.durationMs as number) > 0);
  assert.equal(h.scopes[0].surface, "control");
  assert.equal(h.scopes[0].conversationId, SESSION);
  assert.equal(h.scopes[0].repoId, "repo-1");
});

test("POST should record an unconfirmed result when the stream breaks", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness({
    exec: async () => sse([{ type: "log", stream: "stdout", data: "partial" }]),
  });
  const response = await createOperatorCommandPostHandler(h.deps)(post(valid));
  await response.text();
  await Promise.all(h.background);
  const record = (
    h.saved[0].message.metadata as {
      operator_command: { exitCode: unknown; error?: string };
    }
  ).operator_command;
  assert.equal(record.exitCode, null);
  assert.match(record.error ?? "", /connection ended/i);
});

test("POST should reject unauthenticated callers before touching the sandbox", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness({
    user: Response.json({ error: "Unauthorized" }, { status: 401 }),
  });
  const response = await createOperatorCommandPostHandler(h.deps)(post(valid));
  assert.equal(response.status, 401);
  assert.equal(h.execRequests.length, 0);
});

test("POST should reject invalid input", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness();
  const handler = createOperatorCommandPostHandler(h.deps);
  for (const body of [
    { ...valid, command: "   " },
    { ...valid, kind: "deploy" },
    { ...valid, sandboxId: "not-a-uuid" },
    { ...valid, command: "x".repeat(4001) },
  ]) {
    const response = await handler(post(body));
    assert.equal(response.status, 400);
  }
  assert.equal(h.execRequests.length, 0);
});

test("POST should not run commands on another user's session", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness({ session: false });
  const response = await createOperatorCommandPostHandler(h.deps)(post(valid));
  assert.equal(response.status, 404);
  assert.equal(h.execRequests.length, 0);
});

test("POST should apply the shell guard the agent's commands use", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness();
  const response = await createOperatorCommandPostHandler(h.deps)(
    post({ ...valid, kind: "custom", command: "cat ~/.git-credentials" })
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).code, "credential_access_blocked");
  assert.equal(h.execRequests.length, 0);
});

test("POST should ask for confirmation when command risk flags the command, then run once confirmed", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness({ risky: true });
  const handler = createOperatorCommandPostHandler(h.deps);
  const command = {
    ...valid,
    kind: "custom",
    command: "git push --force origin main",
  };
  const flagged = await handler(post(command));
  assert.equal(flagged.status, 409);
  assert.equal((await flagged.json()).code, "confirmation_required");
  assert.equal(h.execRequests.length, 0);

  const confirmed = await handler(post({ ...command, confirmed: true }));
  assert.equal(confirmed.status, 200);
  await confirmed.text();
  assert.equal(h.execRequests.length, 1);
});

test("POST should not leak provider detail from a failed exec", async () => {
  const { createOperatorCommandPostHandler } = await loadRoute();
  const h = harness({
    exec: async () =>
      Response.json(
        { error: "Status code 400 is not ok: vercel api chdir failed" },
        { status: 500 }
      ),
  });
  const response = await createOperatorCommandPostHandler(h.deps)(post(valid));
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.doesNotMatch(body.error, /vercel|status code/i);
  assert.equal(h.saved.length, 0);
});

test("GET should resolve the project's check commands from package.json", async () => {
  const { createOperatorCheckPlanGetHandler } = await loadRoute();
  const h = harness({
    exec: async () =>
      Response.json({
        exitCode: 0,
        stdout: JSON.stringify({
          available: true,
          packageManager: "pnpm@10.0.0",
          scripts: { test: "defined" },
          lockfiles: ["pnpm-lock.yaml"],
        }),
        stderr: "",
      }),
  });
  const response = await createOperatorCheckPlanGetHandler(h.deps)(
    new Request(
      `https://app.mogplex.test/api/control/commands?sessionId=${SESSION}&sandboxId=${SANDBOX}`
    )
  );
  assert.equal(response.status, 200);
  const { checks } = await response.json();
  assert.deepEqual(
    checks.find((check: { kind: string }) => check.kind === "test"),
    { kind: "test", command: "CI=1 pnpm run test" }
  );
  assert.equal(h.execRequests[0].accept, "application/json");
});

test("GET should validate ids and ownership", async () => {
  const { createOperatorCheckPlanGetHandler } = await loadRoute();
  const bad = await createOperatorCheckPlanGetHandler(harness().deps)(
    new Request("https://app.mogplex.test/api/control/commands?sessionId=x")
  );
  assert.equal(bad.status, 400);
  const h = harness({ session: false });
  const missing = await createOperatorCheckPlanGetHandler(h.deps)(
    new Request(
      `https://app.mogplex.test/api/control/commands?sessionId=${SESSION}&sandboxId=${SANDBOX}`
    )
  );
  assert.equal(missing.status, 404);
  assert.equal(h.execRequests.length, 0);
});
