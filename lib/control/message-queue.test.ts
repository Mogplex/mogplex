import { describe, expect, it } from "vitest";
import {
  cancelControlMessage,
  controlQueueSessions,
  enqueueControlMessage,
  restoreFailedControlMessage,
  retryControlMessage,
  takeNextControlMessage,
  type ControlMessageQueue,
} from "./message-queue";

type Payload = { model: string };

function queued(
  id: string,
  sessionId = "session-a",
  text = `message ${id}`
): Omit<ControlMessageQueue<Payload>[number], "status"> {
  return { id, sessionId, text, payload: { model: "model-x" } };
}

function build(...ids: Array<[string, string?]>): ControlMessageQueue<Payload> {
  return ids.reduce<ControlMessageQueue<Payload>>(
    (queue, [id, sessionId]) =>
      enqueueControlMessage(queue, queued(id, sessionId)),
    []
  );
}

describe("control message queue", () => {
  it("should hold a message sent while the turn runs", () => {
    const queue = build(["1"]);
    const { queue: next, message } = takeNextControlMessage(
      queue,
      "session-a",
      true
    );

    expect(message).toBeNull();
    expect(next).toEqual([{ ...queued("1"), status: "queued" }]);
  });

  it("should release the oldest message when the turn ends", () => {
    const queue = build(["1"], ["2"]);
    const { queue: next, message } = takeNextControlMessage(
      queue,
      "session-a",
      false
    );

    expect(message?.id).toBe("1");
    expect(message?.text).toBe("message 1");
    expect(next.map((entry) => entry.id)).toEqual(["2"]);
  });

  it("should release only the ended session's messages", () => {
    const queue = build(["1", "session-b"], ["2", "session-a"]);
    const { queue: next, message } = takeNextControlMessage(
      queue,
      "session-a",
      false
    );

    expect(message?.id).toBe("2");
    expect(next.map((entry) => entry.id)).toEqual(["1"]);
    expect(takeNextControlMessage(next, "session-a", false).message).toBeNull();
  });

  it("should remove a cancelled message so it is never sent", () => {
    const queue = cancelControlMessage(build(["1"], ["2"]), "1");

    expect(queue.map((entry) => entry.id)).toEqual(["2"]);
    expect(takeNextControlMessage(queue, "session-a", false).message?.id).toBe(
      "2"
    );
  });

  it("should keep the same queue when cancelling an unknown message", () => {
    const queue = build(["1"]);

    expect(cancelControlMessage(queue, "missing")).toBe(queue);
  });

  it("should put a failed send back at the head and wait for the person", () => {
    const { queue: afterTake, message } = takeNextControlMessage(
      build(["1"], ["2"]),
      "session-a",
      false
    );
    if (!message) throw new Error("expected a message");
    const queue = restoreFailedControlMessage(afterTake, message);

    expect(queue.map((entry) => [entry.id, entry.status])).toEqual([
      ["1", "failed"],
      ["2", "queued"],
    ]);
    expect(
      takeNextControlMessage(queue, "session-a", false).message
    ).toBeNull();
  });

  it("should send a failed message again after retry", () => {
    const { queue: afterTake, message } = takeNextControlMessage(
      build(["1"]),
      "session-a",
      false
    );
    if (!message) throw new Error("expected a message");
    const queue = retryControlMessage(
      restoreFailedControlMessage(afterTake, message),
      "1"
    );

    expect(takeNextControlMessage(queue, "session-a", false).message?.id).toBe(
      "1"
    );
  });

  it("should restore a failed message after other sessions' messages when its session has none", () => {
    const message = { ...queued("1", "session-a"), status: "queued" as const };
    const queue = restoreFailedControlMessage(
      build(["2", "session-b"]),
      message
    );

    expect(queue.map((entry) => entry.id)).toEqual(["2", "1"]);
  });

  it("should list each waiting session once", () => {
    const queue = build(
      ["1", "session-a"],
      ["2", "session-b"],
      ["3", "session-a"]
    );

    expect(controlQueueSessions(queue)).toEqual(["session-a", "session-b"]);
  });
});
