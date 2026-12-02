"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelControlMessage,
  controlQueueSessions,
  enqueueControlMessage,
  restoreFailedControlMessage,
  retryControlMessage,
  takeNextControlMessage,
  type ControlMessageQueue,
} from "@/lib/control/message-queue";
import type { ComposerSendOptions } from "./composer";

type SendControlMessage = (
  text: string,
  target: string,
  scope: string,
  options: ComposerSendOptions
) => Promise<boolean>;

export type ControlQueuedMessage =
  ControlMessageQueue<ComposerSendOptions>[number];

/**
 * Holds composer messages sent while a session's turn runs and sends each one,
 * oldest first, as soon as that session's turn ends. A session's latest send
 * path is kept so a background session flushes with its own chat and context.
 */
export function useControlMessageQueue({
  sessionId,
  runningSessionIds,
  send,
}: {
  sessionId: string;
  runningSessionIds: ReadonlySet<string>;
  send: SendControlMessage;
}) {
  const [queue, setQueue] = useState<ControlMessageQueue<ComposerSendOptions>>(
    []
  );
  const [sending, setSending] = useState<ReadonlySet<string>>(() => new Set());
  const senders = useRef(new Map<string, SendControlMessage>());

  useEffect(() => {
    senders.current.set(sessionId, send);
  }, [send, sessionId]);

  useEffect(() => {
    for (const waitingSessionId of controlQueueSessions(queue)) {
      if (sending.has(waitingSessionId)) continue;
      const sender = senders.current.get(waitingSessionId);
      if (!sender) continue;
      const { message } = takeNextControlMessage(
        queue,
        waitingSessionId,
        runningSessionIds.has(waitingSessionId)
      );
      if (!message) continue;
      // One send per session at a time: the turn it starts must finish before
      // the next queued message goes out. The send starts here because a turn
      // ending is a change in the chats' running state, not a user event.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- dequeue together with the send it starts
      setSending((current) => new Set(current).add(waitingSessionId));
      // Remove only the taken message from the latest queue, so an enqueue or
      // cancel that landed after this render is kept.
      setQueue((current) => cancelControlMessage(current, message.id));
      void (async () => {
        let sent = false;
        try {
          sent = await sender(
            message.text,
            "mission",
            "IMPLEMENT",
            message.payload
          );
        } catch (error) {
          console.error("[control] queued message send failed", error);
        }
        if (!sent)
          setQueue((current) => restoreFailedControlMessage(current, message));
        setSending((current) => {
          const remaining = new Set(current);
          remaining.delete(waitingSessionId);
          return remaining;
        });
      })();
      return;
    }
  }, [queue, runningSessionIds, sending]);

  const enqueue = useCallback(
    (text: string, options: ComposerSendOptions) => {
      setQueue((current) =>
        enqueueControlMessage(current, {
          id: crypto.randomUUID(),
          sessionId,
          text,
          payload: options,
        })
      );
    },
    [sessionId]
  );
  const cancel = useCallback((id: string) => {
    setQueue((current) => cancelControlMessage(current, id));
  }, []);
  const retry = useCallback((id: string) => {
    setQueue((current) => retryControlMessage(current, id));
  }, []);

  const messages = useMemo(
    () => queue.filter((message) => message.sessionId === sessionId),
    [queue, sessionId]
  );
  return {
    messages,
    enqueue,
    cancel,
    retry,
  };
}
