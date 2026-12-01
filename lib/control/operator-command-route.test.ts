import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import type { DecisionScope } from "@/lib/decisions/types";
import {
  createOperatorCheckPlanGetHandler,
  createOperatorCommandPostHandler,
  type OperatorCommandDeps,
} from "./operator-command-route";
import { readOperatorCommand } from "./operator-commands";

const SESSION = "11111111-1111-4111-8111-111111111111";
const SANDBOX = "22222222-2222-4222-8222-222222222222";
const COMMAND = "33333333-3333-4333-8333-333333333333";
const encoder = new TextEncoder();
const frame = (event: unknown) =>
  encoder.encode(`data: ${JSON.stringify(event)}\n\n`);

function harness(
  options: {
    session?: boolean;
    risky?: boolean;
    exec?: () => Response | Promise<Response>;
  } = {}
) {
  const order: string[] = [];
  const saved: UIMessage[] = [];
  const scopes: DecisionScope[] = [];
  const background: Array<Promise<unknown>> = [];
  let clock = 1000;
  const deps: OperatorCommandDeps = {
    requireUserId: async () => "user-1",
    store: {
      loadSession: async (userId, sessionId) => {
        order.push(`session:${userId}:${sessionId}`);
        return options.session === false
          ? null
          : { id: sessionId, repoId: "repo-1" };
      },
      save: async (_userId, _sessionId, message) => {
        order.push("save");
        saved.push(message);
        return "saved";
      },
    },
    exec: async () => {
      order.push("exec");
      return (
        (await options.exec?.()) ??
        new Response(
          new Blob([
            frame({ type: "log", stream: "stdout", data: "ok\n" }),
            frame({ type: "done", exitCode: 0, cwd: "/vercel/sandbox" }),
          ]).stream(),
          { headers: { "content-type": "text/event-stream" } }
        )
      );
    },
    isRiskyCommand: async (_command, scope) => {
      order.push("risk");
      scopes.push(scope);
      return options.risky ?? false;
    },
    waitUntil: (work) => {
      background.push(work);
    },
    now: () => (clock += 250),
  };
  return { deps, order, saved, scopes, background };
}

const post = (body: Record<string, unknown>) =>
  new Request("https://app.test/api/control/commands", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sessionId: SESSION,
      sandboxId: SANDBOX,
      commandId: COMMAND,
      kind: "test",
      command: "CI=1 pnpm run test",
      ...body,
    }),
  });

describe("createOperatorCommandPostHandler", () => {
  it("should check the caller's session before any gate or exec", async () => {
    const h = harness({ session: false });
    const response = await createOperatorCommandPostHandler(h.deps)(post({}));
    expect(response.status).toBe(404);
    expect(h.order).toEqual([`session:user-1:${SESSION}`]);
  });

  it("should block a guarded command with 422 before the risk gate or exec", async () => {
    const h = harness();
    const response = await createOperatorCommandPostHandler(h.deps)(
      post({ kind: "custom", command: "printenv" })
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "credential_access_blocked",
    });
    expect(h.order).not.toContain("risk");
    expect(h.order).not.toContain("exec");
  });

  it("should return 409 for a flagged command and run it only once confirmed", async () => {
    const h = harness({ risky: true });
    const handler = createOperatorCommandPostHandler(h.deps);
    const flagged = await handler(
      post({ kind: "custom", command: "git push --force" })
    );
    expect(flagged.status).toBe(409);
    expect(await flagged.json()).toMatchObject({
      code: "confirmation_required",
    });
    expect(h.order).not.toContain("exec");
    expect(h.scopes[0]).toMatchObject({
      surface: "control",
      userId: "user-1",
      repoId: "repo-1",
      conversationId: SESSION,
    });

    const confirmed = await handler(
      post({ kind: "custom", command: "git push --force", confirmed: true })
    );
    expect(confirmed.status).toBe(200);
    await confirmed.text();
    expect(h.order.filter((step) => step === "risk")).toHaveLength(1);
    expect(h.order).toContain("exec");
  });

  it("should stream to the caller while a copy of the stream is persisted in the background", async () => {
    let finish!: () => void;
    const h = harness({
      exec: () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(
                frame({ type: "log", stream: "stdout", data: "1 failing\n" })
              );
              finish = () => {
                controller.enqueue(
                  frame({ type: "done", exitCode: 1, cwd: "/vercel/sandbox" })
                );
                controller.close();
              };
            },
          }),
          { headers: { "content-type": "text/event-stream" } }
        ),
    });
    const response = await createOperatorCommandPostHandler(h.deps)(post({}));
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(h.background).toHaveLength(1);
    expect(h.saved).toHaveLength(0);

    finish();
    expect(await response.text()).toContain("1 failing");
    await Promise.all(h.background);
    expect(h.saved).toHaveLength(1);
    expect(h.saved[0]).toMatchObject({
      id: `operator-command-${COMMAND}`,
      role: "system",
    });
    expect(readOperatorCommand(h.saved[0].metadata)).toMatchObject({
      exitCode: 1,
      stdout: "1 failing\n",
    });
  });

  it("should persist an immediate answer with its error before responding", async () => {
    const h = harness({
      exec: () =>
        Response.json({
          exitCode: 1,
          stdout: "",
          stderr: "",
          error: "Interactive commands are not supported here.",
        }),
    });
    const response = await createOperatorCommandPostHandler(h.deps)(post({}));
    expect(response.status).toBe(200);
    expect(h.background).toHaveLength(0);
    expect(readOperatorCommand(h.saved[0].metadata)).toMatchObject({
      exitCode: 1,
      error: "Interactive commands are not supported here.",
    });
  });

  it("should hide provider detail from a failed exec and store nothing", async () => {
    const h = harness({
      exec: () =>
        Response.json({ error: "Status code 400 is not ok" }, { status: 500 }),
    });
    const response = await createOperatorCommandPostHandler(h.deps)(post({}));
    expect(response.status).toBe(502);
    expect((await response.json()).error).not.toMatch(/status code/i);
    expect(h.saved).toHaveLength(0);
  });
});

describe("createOperatorCheckPlanGetHandler", () => {
  const get = (query: string) =>
    new Request(`https://app.test/api/control/commands?${query}`);

  it("should check the session before probing the sandbox", async () => {
    const h = harness({ session: false });
    const response = await createOperatorCheckPlanGetHandler(h.deps)(
      get(`sessionId=${SESSION}&sandboxId=${SANDBOX}`)
    );
    expect(response.status).toBe(404);
    expect(h.order).not.toContain("exec");
  });

  it("should report an unparseable package.json as unreadable", async () => {
    const h = harness({
      exec: () =>
        Response.json({
          exitCode: 0,
          stdout: JSON.stringify({
            available: true,
            parsed: false,
            scripts: {},
            lockfiles: [],
          }),
        }),
    });
    const response = await createOperatorCheckPlanGetHandler(h.deps)(
      get(`sessionId=${SESSION}&sandboxId=${SANDBOX}`)
    );
    const { checks } = await response.json();
    expect(checks[0]).toEqual({
      kind: "typecheck",
      command: null,
      reason: "Could not read the project's scripts",
    });
  });
});
