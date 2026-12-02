import assert from "node:assert/strict";
import test from "node:test";
import type { ComposerSendOptions } from "../../components/control/composer";
import { useControlMessageQueue } from "../../components/control/use-control-message-queue";
import { installControlHookDom } from "../support/control-hook-dom";

const SESSION = "session-1";
const OPTIONS: ComposerSendOptions = {
  model: "test/model",
  permissions: "Skip Permissions",
  mode: "run",
  files: [],
};
const RUNNING: ReadonlySet<string> = new Set([SESSION]);
const IDLE: ReadonlySet<string> = new Set();

type SendResult = boolean | Promise<boolean>;

async function renderQueue(result: (text: string) => SendResult = () => true) {
  const cleanup = installControlHookDom();
  const { renderHook, act, waitFor } = await import("@testing-library/react");
  const sent: string[] = [];
  const send = async (
    text: string,
    _target: string,
    _scope: string,
    options: ComposerSendOptions
  ) => {
    assert.equal(options.model, OPTIONS.model);
    sent.push(text);
    return result(text);
  };
  const view = renderHook(
    ({ running }: { running: ReadonlySet<string> }) =>
      useControlMessageQueue({
        sessionId: SESSION,
        runningSessionIds: running,
        send,
      }),
    { initialProps: { running: RUNNING } }
  );
  return {
    view,
    sent,
    act,
    waitFor,
    queued: () =>
      view.result.current.messages.map((message) => [
        message.text,
        message.status,
      ]),
    async dispose() {
      view.unmount();
      await new Promise((resolve) => setImmediate(resolve));
      cleanup();
    },
  };
}

test("should hold a message sent while the turn runs", async () => {
  const q = await renderQueue();
  try {
    await q.act(async () =>
      q.view.result.current.enqueue("Also add tests", OPTIONS)
    );

    assert.deepEqual(q.queued(), [["Also add tests", "queued"]]);
    assert.deepEqual(q.sent, []);
  } finally {
    await q.dispose();
  }
});

test("should send the queued message when the turn ends", async () => {
  const q = await renderQueue();
  try {
    await q.act(async () =>
      q.view.result.current.enqueue("Also add tests", OPTIONS)
    );
    await q.act(async () => q.view.rerender({ running: IDLE }));

    await q.waitFor(() => assert.deepEqual(q.sent, ["Also add tests"]));
    assert.deepEqual(q.queued(), []);
  } finally {
    await q.dispose();
  }
});

test("should never send a cancelled message", async () => {
  const q = await renderQueue();
  try {
    await q.act(async () =>
      q.view.result.current.enqueue("Drop this", OPTIONS)
    );
    const [message] = q.view.result.current.messages;
    await q.act(async () => q.view.result.current.cancel(message.id));
    await q.act(async () => q.view.rerender({ running: IDLE }));

    assert.deepEqual(q.queued(), []);
    assert.deepEqual(q.sent, []);
  } finally {
    await q.dispose();
  }
});

test("should send one queued message per finished turn, in order", async () => {
  const firstAdmitted = Promise.withResolvers<boolean>();
  const q = await renderQueue((text) =>
    text === "First" ? firstAdmitted.promise : true
  );
  try {
    await q.act(async () => q.view.result.current.enqueue("First", OPTIONS));
    await q.act(async () => q.view.result.current.enqueue("Second", OPTIONS));
    await q.act(async () => q.view.rerender({ running: IDLE }));
    await q.waitFor(() => assert.deepEqual(q.sent, ["First"]));
    // The first message starts a turn; the second waits for it.
    await q.act(async () => q.view.rerender({ running: RUNNING }));
    await q.act(async () => firstAdmitted.resolve(true));
    assert.deepEqual(q.queued(), [["Second", "queued"]]);
    assert.deepEqual(q.sent, ["First"]);

    await q.act(async () => q.view.rerender({ running: IDLE }));

    await q.waitFor(() => assert.deepEqual(q.sent, ["First", "Second"]));
  } finally {
    await q.dispose();
  }
});

test("should keep a message whose send failed until the person retries it", async () => {
  let attempts = 0;
  const q = await renderQueue(() => ++attempts > 1);
  try {
    await q.act(async () => q.view.result.current.enqueue("Retry me", OPTIONS));
    await q.act(async () => q.view.rerender({ running: IDLE }));
    await q.waitFor(() =>
      assert.deepEqual(q.queued(), [["Retry me", "failed"]])
    );
    assert.equal(attempts, 1);

    const [message] = q.view.result.current.messages;
    await q.act(async () => q.view.result.current.retry(message.id));

    await q.waitFor(() => assert.deepEqual(q.queued(), []));
    assert.deepEqual(q.sent, ["Retry me", "Retry me"]);
  } finally {
    await q.dispose();
  }
});

test("should mark a message failed when the send path throws", async () => {
  const q = await renderQueue(() => {
    throw new Error("network down");
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    await q.act(async () => q.view.result.current.enqueue("Throws", OPTIONS));
    await q.act(async () => q.view.rerender({ running: IDLE }));

    await q.waitFor(() => assert.deepEqual(q.queued(), [["Throws", "failed"]]));
  } finally {
    console.error = originalError;
    await q.dispose();
  }
});

test("should send a background session's message through that session's send path when its turn ends", async () => {
  const cleanup = installControlHookDom();
  const { renderHook, act, waitFor } = await import("@testing-library/react");
  const sentBy: Record<"a" | "b", string[]> = { a: [], b: [] };
  const sendFor =
    (key: "a" | "b") =>
    async (
      text: string,
      _target: string,
      _scope: string,
      _options: ComposerSendOptions
    ) => {
      sentBy[key].push(text);
      return true;
    };
  const sendA = sendFor("a");
  const sendB = sendFor("b");
  type Props = {
    sessionId: string;
    running: ReadonlySet<string>;
    send: typeof sendA;
  };
  const initialProps: Props = {
    sessionId: "session-a",
    running: new Set(["session-a"]),
    send: sendA,
  };
  const view = renderHook(
    ({ sessionId, running, send }: Props) =>
      useControlMessageQueue({ sessionId, runningSessionIds: running, send }),
    { initialProps }
  );
  try {
    await act(async () =>
      view.result.current.enqueue("For session A", OPTIONS)
    );
    // Switch to session B while A's turn keeps running.
    await act(async () =>
      view.rerender({
        sessionId: "session-b",
        running: new Set(["session-a"]),
        send: sendB,
      })
    );
    assert.deepEqual(view.result.current.messages, []);
    assert.deepEqual(sentBy, { a: [], b: [] });

    await act(async () =>
      view.rerender({ sessionId: "session-b", running: new Set(), send: sendB })
    );

    await waitFor(() => assert.deepEqual(sentBy.a, ["For session A"]));
    assert.deepEqual(sentBy.b, []);
  } finally {
    view.unmount();
    await new Promise((resolve) => setImmediate(resolve));
    cleanup();
  }
});
