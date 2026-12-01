import { consumeTerminalExecStream } from "@/lib/sandbox/terminal-exec-stream";
import {
  buildOperatorCommandRecord,
  outputTail,
  type OperatorCommandKind,
  type OperatorCommandRecord,
} from "./operator-commands";

// Enough to cover the stored tails; older output is only needed live.
const OBSERVED_CHARS = 16_000;
const INTERRUPTED =
  "The connection ended before the command finished. Check the sandbox before rerunning it.";

export type OperatorCommandRun = {
  id: string;
  kind: OperatorCommandKind;
  command: string;
  sandboxId: string;
  startedAt: number;
};

/**
 * Read a copy of the exec event stream to its end and return the finished
 * command's record. Never throws: a broken stream records an unconfirmed
 * result instead of losing the command.
 */
export async function observeOperatorCommandStream(
  stream: ReadableStream<Uint8Array>,
  run: OperatorCommandRun,
  now: () => number
): Promise<OperatorCommandRecord> {
  let stdout = "";
  let stderr = "";
  let exitCode: number | null = null;
  let error: string | undefined;
  let finishedAt: number | null = null;
  try {
    await consumeTerminalExecStream(new Response(stream), (event) => {
      switch (event.type) {
        case "log": {
          if (event.stream === "stdout")
            stdout = outputTail(stdout + event.data, OBSERVED_CHARS);
          else stderr = outputTail(stderr + event.data, OBSERVED_CHARS);

          break;
        }
        case "done": {
          exitCode = event.exitCode;
          finishedAt = now();

          break;
        }
        case "error": {
          error = event.data;
          finishedAt = now();

          break;
        }
        case "cancelled": {
          error = "Command cancelled.";
          finishedAt = now();

          break;
        }
        // No default
      }
    });
  } catch {
    error ??= INTERRUPTED;
  }
  const end = finishedAt ?? now();
  return buildOperatorCommandRecord({
    ...run,
    exitCode,
    durationMs: end - run.startedAt,
    stdout,
    stderr,
    error,
    finishedAt: new Date(end),
  });
}

/** Record for a command the exec route answered without a stream. */
export function immediateOperatorCommandRecord(
  run: OperatorCommandRun,
  result: {
    exitCode?: unknown;
    stdout?: unknown;
    stderr?: unknown;
    error?: unknown;
  },
  now: number
): OperatorCommandRecord {
  return buildOperatorCommandRecord({
    ...run,
    exitCode:
      typeof result.exitCode === "number" && Number.isInteger(result.exitCode)
        ? result.exitCode
        : null,
    durationMs: now - run.startedAt,
    stdout: typeof result.stdout === "string" ? result.stdout : "",
    stderr: typeof result.stderr === "string" ? result.stderr : "",
    error:
      typeof result.error === "string" && result.error.trim()
        ? result.error.trim()
        : undefined,
    finishedAt: new Date(now),
  });
}
