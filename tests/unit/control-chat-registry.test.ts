import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import { ControlChatRegistry } from "../../components/control/use-control-chats";

function userMessage(id: string, text: string): UIMessage {
  return { id, role: "user", parts: [{ type: "text", text }] };
}

test("archive reservations reject submissions and approvals without changing chat state", async () => {
  const registry = new ControlChatRegistry(
    async () => {},
    () => {},
    () => {}
  );
  registry.hydrate("target", [userMessage("saved", "Keep this transcript")]);
  const chat = registry.get("target");
  const release = registry.reserveArchive("target");
  assert.ok(release);
  assert.equal(registry.reserveArchive("target"), null);
  assert.equal(registry.canArchive("other"), true);
  await assert.rejects(
    chat.sendMessage({ text: "A concurrent reply" }),
    /archive to finish/
  );
  await assert.rejects(async () => {
    await chat.addToolApprovalResponse({ id: "approval", approved: true });
  }, /archive to finish/);
  assert.deepEqual(chat.messages, [
    userMessage("saved", "Keep this transcript"),
  ]);
  assert.equal(chat.status, "ready");
  release();
  assert.equal(registry.canArchive("target"), true);
  registry.remove("target");
  await assert.rejects(
    chat.sendMessage({ text: "A stale composer callback" }),
    /no longer available/
  );
  registry.dispose();
});

async function flushMicrotasks() {
  await new Promise<void>((resolve) => setImmediate(resolve));
}

test("ControlChatRegistry observes independent real Chat stores", () => {
  const snapshots: Array<{ sessionId: string; messages: UIMessage[] }> = [];
  const registry = new ControlChatRegistry(
    async () => {},
    () => {},
    (sessionId, chat) => {
      snapshots.push({ sessionId, messages: chat.messages });
    }
  );

  const chatA = registry.get("session-a");
  const chatB = registry.get("session-b");
  assert.notEqual(chatA, chatB);

  assert.equal(
    registry.hydrate("session-a", [userMessage("a-1", "old")]),
    true
  );
  assert.equal(
    registry.hydrate("session-a", [userMessage("a-2", "fresh")]),
    true
  );
  chatB.messages = [userMessage("b-1", "parallel")];

  assert.deepEqual(
    snapshots.map(({ sessionId, messages }) => [
      sessionId,
      messages[0]?.parts[0]?.type === "text" ? messages[0].parts[0].text : null,
    ]),
    [
      ["session-a", "old"],
      ["session-a", "fresh"],
      ["session-b", "parallel"],
    ]
  );

  registry.dispose();
});

test("ControlChatRegistry preserves local messages until persistence recovers", async () => {
  let settlePersist: ((result: "resolve" | "reject") => void) | undefined;
  const persistErrors: string[] = [];
  const registry = new ControlChatRegistry(
    () =>
      new Promise<void>((resolve, reject) => {
        settlePersist = (result) =>
          result === "resolve" ? resolve() : reject(new Error("offline"));
      }),
    () => {},
    () => {},
    (sessionId, failed) => {
      if (failed) persistErrors.push(sessionId);
    }
  );
  const local = [userMessage("local", "unsaved")];
  const stale = [userMessage("stale", "server")];

  assert.equal(registry.hydrate("session-a", local), true);
  const failedPersist = registry.persistFinishedMessages("session-a", local);
  assert.equal(registry.canArchive("session-a"), false);
  assert.equal(registry.hydrate("session-a", stale), false);
  await flushMicrotasks();
  settlePersist?.("reject");
  await failedPersist;
  assert.equal(registry.canArchive("session-a"), false);

  assert.equal(registry.hydrate("session-a", stale), false);
  assert.deepEqual(registry.get("session-a").messages, local);
  assert.deepEqual(persistErrors, ["session-a"]);

  const recoveredPersist = registry.persistFinishedMessages("session-a", local);
  assert.equal(registry.hydrate("session-a", stale), false);
  await flushMicrotasks();
  settlePersist?.("resolve");
  await recoveredPersist;
  assert.equal(registry.canArchive("session-a"), true);
  assert.equal(registry.hydrate("session-a", stale), true);

  registry.dispose();
});

test("ControlChatRegistry serializes overlapping persists per session", async () => {
  const starts: string[] = [];
  const settlements: Array<(result: "resolve" | "reject") => void> = [];
  const states: boolean[] = [];
  const registry = new ControlChatRegistry(
    (_sessionId, messages) =>
      new Promise<void>((resolve, reject) => {
        starts.push(messages[0]?.id ?? "missing");
        settlements.push((result) =>
          result === "resolve" ? resolve() : reject(new Error("offline"))
        );
      }),
    () => {},
    () => {},
    (_sessionId, failed) => states.push(failed)
  );
  const older = [userMessage("older", "one")];
  const newer = [userMessage("newer", "two")];

  registry.hydrate("session-a", older);
  const first = registry.persistFinishedMessages("session-a", older);
  await flushMicrotasks();
  assert.deepEqual(starts, ["older"]);
  const second = registry.persistFinishedMessages("session-a", newer);

  settlements[0]?.("resolve");
  await first;
  await flushMicrotasks();
  assert.deepEqual(starts, ["older", "newer"]);
  assert.deepEqual(states, []);

  settlements[1]?.("reject");
  await second;
  assert.deepEqual(states, [true]);
  assert.equal(registry.hydrate("session-a", older), false);

  registry.dispose();
});

test("ControlChatRegistry coalesces same-tick persists to the newest transcript", async () => {
  const persisted: string[] = [];
  const registry = new ControlChatRegistry(
    async (_sessionId, messages) => {
      persisted.push(messages[0]?.id ?? "missing");
    },
    () => {},
    () => {}
  );
  const older = [userMessage("older", "one")];
  const newer = [userMessage("newer", "two")];

  const first = registry.persistFinishedMessages("session-a", older);
  const second = registry.persistFinishedMessages("session-a", newer);
  await Promise.all([first, second]);

  assert.deepEqual(persisted, ["newer"]);
  registry.dispose();
});

// MOGPLEX-1X: a failed cancel rejected the Stop button's promise. Nothing
// handled it, so the user saw no message and the browser reported an
// unhandled rejection.
const STOP_FAILED = "Could not stop the agent. Try again.";
const STOP_SESSION = "11111111-1111-4111-8111-111111111111";

type TurnState = { status: string; id?: string } | "unavailable";

function stopFixture(
  context: { mock: { method: typeof import("node:test").mock.method } },
  cancel: () => Promise<Response>
) {
  // Failed cancels are logged; keep them out of the test output.
  const logged = context.mock.method(console, "error", () => {});
  let turn: TurnState = { status: "streaming" };
  const snapshots: Array<{ error: Error | undefined }> = [];
  context.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/control/turns")) {
      if (turn === "unavailable") throw new TypeError("Failed to fetch");
      return Response.json({
        messages: [],
        call: { id: turn.id ?? "call-1", status: turn.status },
      });
    }
    if (url === "/api/observability/calls/call-1/cancel") return cancel();
    throw new Error(`Unexpected request: ${url}`);
  });
  const registry = new ControlChatRegistry(
    async () => {},
    () => {},
    (_sessionId, chat) => {
      snapshots.push({ error: chat.error });
    }
  );
  return {
    registry,
    logged,
    lastError: () => snapshots.at(-1)?.error?.message,
    setTurn: (next: TurnState) => {
      turn = next;
    },
  };
}

for (const [failure, cancel] of [
  [
    "the server rejects the cancel",
    async () => new Response(null, { status: 500 }),
  ],
  [
    "the cancel request cannot reach the server",
    async (): Promise<Response> => {
      throw new TypeError("Failed to fetch");
    },
  ],
] as const) {
  test(`should show the Stop failure on the session when ${failure}`, async (context) => {
    const { registry, lastError } = stopFixture(context, cancel);
    const chat = registry.get(STOP_SESSION);
    await registry.refreshRemote(STOP_SESSION);

    await chat.stop();

    assert.equal(lastError(), STOP_FAILED);
    registry.dispose();
  });
}

test("should treat a cancel 409 for an ended call as a successful Stop", async (context) => {
  const { registry, lastError } = stopFixture(context, async () =>
    Response.json({ error: "Call is no longer active" }, { status: 409 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);

  await chat.stop();

  assert.equal(lastError(), undefined);
  registry.dispose();
});

test("should show the Stop failure and log the reason when the sandbox is not ready", async (context) => {
  const { registry, lastError, logged } = stopFixture(context, async () =>
    Response.json({ error: "Sandbox is not ready" }, { status: 409 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);

  await chat.stop();

  assert.equal(lastError(), STOP_FAILED);
  assert.deepEqual(logged.mock.calls.at(-1)?.arguments, [
    "[control] cancel request failed",
    { callId: "call-1", status: 409, error: "Sandbox is not ready" },
  ]);
  registry.dispose();
});

test("should clear the Stop failure when the operator dismisses it", async (context) => {
  const { registry, lastError } = stopFixture(
    context,
    async () => new Response(null, { status: 500 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);
  await chat.stop();
  assert.equal(lastError(), STOP_FAILED);

  chat.clearError();

  assert.equal(lastError(), undefined);
  registry.dispose();
});

test("should show the Stop failure over an earlier chat error", async (context) => {
  const { registry, lastError } = stopFixture(
    context,
    async () => new Response(null, { status: 500 })
  );
  const chat = registry.get(STOP_SESSION);
  // A dropped connection fails the chat request first: the fixture rejects
  // /api/control/chat, which leaves an error on the Chat.
  await chat.sendMessage({ text: "Keep going" }).catch(() => undefined);
  assert.ok(chat.error);
  await registry.refreshRemote(STOP_SESSION);

  await chat.stop();

  assert.equal(lastError(), STOP_FAILED);
  registry.dispose();
});

test("should keep the Stop failure while the turn runs and clear it when the turn ends", async (context) => {
  const { registry, lastError, setTurn } = stopFixture(
    context,
    async () => new Response(null, { status: 500 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);
  await chat.stop();

  // Realtime updates of the still-running turn refresh the session.
  await registry.refreshRemote(STOP_SESSION);
  assert.equal(lastError(), STOP_FAILED);

  setTurn({ status: "cancelled" });
  await registry.refreshRemote(STOP_SESSION);
  assert.equal(lastError(), undefined);
  registry.dispose();
});

test("should take the Stop failure down when a retried Stop succeeds", async (context) => {
  let cancelStatus = 500;
  const { registry, lastError, setTurn } = stopFixture(
    context,
    async () => new Response(null, { status: cancelStatus })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);
  await chat.stop();
  assert.equal(lastError(), STOP_FAILED);
  cancelStatus = 200;
  setTurn("unavailable");
  context.mock.method(console, "error", () => {});

  await chat.stop();

  assert.equal(lastError(), undefined);
  registry.dispose();
});

test("should not show an old Stop failure on a different running turn", async (context) => {
  const { registry, lastError, setTurn } = stopFixture(
    context,
    async () => new Response(null, { status: 500 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);
  await chat.stop();
  assert.equal(lastError(), STOP_FAILED);

  setTurn({ status: "streaming", id: "call-2" });
  await registry.refreshRemote(STOP_SESSION);

  assert.equal(lastError(), undefined);
  registry.dispose();
});

test("should resolve Stop when the refresh after a successful cancel fails", async (context) => {
  const { registry, setTurn } = stopFixture(
    context,
    async () => new Response(null, { status: 200 })
  );
  const chat = registry.get(STOP_SESSION);
  await registry.refreshRemote(STOP_SESSION);
  setTurn("unavailable");
  context.mock.method(console, "error", () => {});

  await chat.stop();

  registry.dispose();
});
