/**
 * Messages a person sends while a Control turn is running. The durable turn
 * reads its transcript once, at admission, so a mid-turn message cannot reach
 * the running agent; it waits here and starts the next turn instead.
 *
 * The queue is ordered per session. Only the head of a session's queue may be
 * sent, one per idle moment, so queued messages arrive in the order they were
 * written. A head whose send failed stays in place, marked failed, until the
 * person retries or cancels it.
 */
export type QueuedControlMessageStatus = "queued" | "failed";

export type QueuedControlMessage<Payload> = {
  id: string;
  sessionId: string;
  text: string;
  payload: Payload;
  status: QueuedControlMessageStatus;
};

export type ControlMessageQueue<Payload> =
  readonly QueuedControlMessage<Payload>[];

/** Adds a message to the end of its session's queue. */
export function enqueueControlMessage<Payload>(
  queue: ControlMessageQueue<Payload>,
  message: Omit<QueuedControlMessage<Payload>, "status">
): ControlMessageQueue<Payload> {
  return [...queue, { ...message, status: "queued" }];
}

/** Removes a queued or failed message; an unknown id leaves the queue as is. */
export function cancelControlMessage<Payload>(
  queue: ControlMessageQueue<Payload>,
  id: string
): ControlMessageQueue<Payload> {
  return queue.some((message) => message.id === id)
    ? queue.filter((message) => message.id !== id)
    : queue;
}

/** The sessions that have at least one message waiting. */
export function controlQueueSessions<Payload>(
  queue: ControlMessageQueue<Payload>
): string[] {
  return [...new Set(queue.map((message) => message.sessionId))];
}

/**
 * Takes the head of a session's queue when its turn has ended. Returns no
 * message while the turn runs, when the queue is empty, or when the head
 * failed and waits for the person.
 */
export function takeNextControlMessage<Payload>(
  queue: ControlMessageQueue<Payload>,
  sessionId: string,
  running: boolean
): {
  queue: ControlMessageQueue<Payload>;
  message: QueuedControlMessage<Payload> | null;
} {
  if (running) return { queue, message: null };
  const head = queue.find((message) => message.sessionId === sessionId);
  if (head?.status !== "queued") return { queue, message: null };
  return { queue: queue.filter((message) => message !== head), message: head };
}

/** Puts a message whose send failed back at the head of its session. */
export function restoreFailedControlMessage<Payload>(
  queue: ControlMessageQueue<Payload>,
  message: QueuedControlMessage<Payload>
): ControlMessageQueue<Payload> {
  const failed = { ...message, status: "failed" as const };
  const index = queue.findIndex(
    (entry) => entry.sessionId === message.sessionId
  );
  if (index === -1) return [...queue, failed];
  return [...queue.slice(0, index), failed, ...queue.slice(index)];
}

/** Marks a failed message as queued again so the next idle moment sends it. */
export function retryControlMessage<Payload>(
  queue: ControlMessageQueue<Payload>,
  id: string
): ControlMessageQueue<Payload> {
  return queue.map((message) =>
    message.id === id && message.status === "failed"
      ? { ...message, status: "queued" }
      : message
  );
}
