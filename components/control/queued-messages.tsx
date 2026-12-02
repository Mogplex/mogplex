"use client";

import { Attachment, User, Xmark } from "iconoir-react";
import type { ControlQueuedMessage } from "./use-control-message-queue";

/**
 * Messages the person sent while the agent was working. They sit at the end
 * of the thread, in send order, until the turn ends and each starts the next
 * turn; until then each one can be cancelled.
 */
export function QueuedMessages({
  messages,
  onCancel,
  onRetry,
}: {
  messages: readonly ControlQueuedMessage[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  if (messages.length === 0) return null;
  return (
    <ol aria-label="Queued messages" className="space-y-3">
      {messages.map((message) => {
        const failed = message.status === "failed";
        return (
          <li
            key={message.id}
            data-testid="control-queued-message"
            data-status={message.status}
            className="rounded-lg border border-dashed border-ink-700 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-full bg-ink-800">
                <User className="size-3.5 text-ink-300" strokeWidth={1.8} />
              </div>
              <span className="text-[13px] font-semibold text-ink-100">YOU</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[11px] ${
                  failed ? "bg-delr/10 text-delr" : "bg-ink-800 text-ink-300"
                }`}
              >
                {failed ? "Not sent" : "Queued"}
              </span>
              <span className="min-w-0 truncate text-xs text-ink-400">
                {failed
                  ? "Retry to send it, or cancel it."
                  : "Sends when the agent finishes this turn"}
              </span>
              <div className="ml-auto flex items-center gap-1">
                {failed ? (
                  <button
                    type="button"
                    onClick={() => onRetry(message.id)}
                    className="rounded-md px-2 py-1 text-xs text-ink-300 hover:bg-muted hover:text-foreground"
                  >
                    Retry
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="Cancel queued message"
                  title="Cancel queued message"
                  onClick={() => onCancel(message.id)}
                  className="flex size-7 items-center justify-center rounded-md text-ink-400 hover:bg-muted hover:text-foreground"
                >
                  <Xmark className="size-4" strokeWidth={1.8} />
                </button>
              </div>
            </div>
            {message.text ? (
              <p className="whitespace-pre-wrap break-words px-9 py-1 text-sm leading-6 text-ink-200">
                {message.text}
              </p>
            ) : null}
            {message.payload.files.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 px-9 pb-1">
                {message.payload.files.map((file) => (
                  <span
                    key={file.id}
                    className="inline-flex max-w-48 items-center gap-1 rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[10px] text-ink-300"
                  >
                    <Attachment className="size-3 shrink-0" strokeWidth={1.6} />
                    <span className="truncate">{file.filename ?? file.mediaType}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
