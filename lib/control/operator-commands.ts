import { z } from "zod";
import type { UIMessage } from "ai";
import {
  CHECK_KINDS,
  type CheckKind,
} from "@/lib/agents/orchestrator/checks/plan";

/**
 * Commands the operator runs directly in the session's sandbox from the
 * Control header, beside (not through) the agent. Each finished command is
 * stored once in the session transcript as a system message carrying its
 * record, so the timeline can show it and the agent reads it as context on its
 * next turn.
 */
export const OPERATOR_COMMAND_KINDS = [...CHECK_KINDS, "custom"] as const;
export type OperatorCommandKind = (typeof OPERATOR_COMMAND_KINDS)[number];

export const OPERATOR_CHECK_LABELS: Record<CheckKind, string> = {
  test: "Tests",
  typecheck: "Typecheck",
  lint: "Lint",
  build: "Build",
};

const STDOUT_TAIL_CHARS = 4000;
const STDERR_TAIL_CHARS = 2000;
const NOTE_TAIL_LINES = 8;
const NOTE_TAIL_CHARS = 600;
const MESSAGE_ID_PREFIX = "operator-command-";

export const operatorCommandRecordSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  kind: z.enum(OPERATOR_COMMAND_KINDS),
  command: z.string(),
  sandboxId: z.string(),
  exitCode: z.number().int().nullable(),
  durationMs: z.number().nonnegative(),
  stdout: z.string(),
  stderr: z.string(),
  error: z.string().optional(),
  finishedAt: z.string(),
});
export type OperatorCommandRecord = z.infer<typeof operatorCommandRecordSchema>;
export type OperatorCommandStatus = "passed" | "failed" | "unconfirmed";

export function isCheckKind(kind: OperatorCommandKind): kind is CheckKind {
  return kind !== "custom";
}

/** Exit 0 passes, any other code fails, and no code means no confirmed result. */
export function operatorCommandStatus(
  record: Pick<OperatorCommandRecord, "exitCode">
): OperatorCommandStatus {
  if (record.exitCode === null) return "unconfirmed";
  return record.exitCode === 0 ? "passed" : "failed";
}

export function formatDuration(durationMs: number) {
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  const seconds = durationMs / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${Math.round(seconds % 60)}s`;
}

/** Keep the end of the output: failures are reported last. */
export function outputTail(text: string, maxChars: number) {
  return text.length > maxChars ? text.slice(-maxChars) : text;
}

export function buildOperatorCommandRecord(input: {
  id: string;
  kind: OperatorCommandKind;
  command: string;
  sandboxId: string;
  exitCode: number | null;
  durationMs: number;
  stdout: string;
  stderr: string;
  error?: string;
  finishedAt: Date;
}): OperatorCommandRecord {
  return {
    version: 1,
    id: input.id,
    kind: input.kind,
    command: input.command,
    sandboxId: input.sandboxId,
    exitCode: input.exitCode,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    stdout: outputTail(input.stdout, STDOUT_TAIL_CHARS),
    stderr: outputTail(input.stderr, STDERR_TAIL_CHARS),
    ...(input.error ? { error: input.error } : {}),
    finishedAt: input.finishedAt.toISOString(),
  };
}

const STATUS_WORDS: Record<OperatorCommandStatus, string> = {
  passed: "passed",
  failed: "failed",
  unconfirmed: "result unconfirmed",
};

/** One short note for the agent: what ran, how it ended, and the last lines. */
export function operatorCommandNote(record: OperatorCommandRecord) {
  const status = operatorCommandStatus(record);
  const outcome =
    record.exitCode === null
      ? `ended without a confirmed exit code (${STATUS_WORDS[status]})`
      : `exited ${record.exitCode} (${STATUS_WORDS[status]})`;
  const output = [record.stdout, record.stderr, record.error ?? ""]
    .join("\n")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .slice(-NOTE_TAIL_LINES)
    .join("\n");
  const tail = outputTail(output, NOTE_TAIL_CHARS);
  return [
    `[Operator command] The user ran \`${record.command}\` in the sandbox themselves, outside your tool calls. It ${outcome} after ${formatDuration(record.durationMs)}. This is context, not a new request.`,
    ...(tail ? [`Last output:\n${tail}`] : []),
  ].join("\n");
}

export function operatorCommandMessageId(commandId: string) {
  return `${MESSAGE_ID_PREFIX}${commandId}`;
}

export function buildOperatorCommandMessage(
  record: OperatorCommandRecord
): UIMessage {
  return {
    id: operatorCommandMessageId(record.id),
    role: "system",
    parts: [{ type: "text", text: operatorCommandNote(record) }],
    metadata: { operator_command: record },
  };
}

export function readOperatorCommand(
  metadata: unknown
): OperatorCommandRecord | null {
  if (!metadata || typeof metadata !== "object") return null;
  const parsed = operatorCommandRecordSchema.safeParse(
    (metadata as Record<string, unknown>).operator_command
  );
  return parsed.success ? parsed.data : null;
}

export function isOperatorCommandMessage(message: {
  role?: unknown;
  metadata?: unknown;
}) {
  return (
    message.role === "system" && readOperatorCommand(message.metadata) !== null
  );
}

type StoredMessage = { id?: unknown; role?: unknown; parts?: unknown };

function hasPendingApproval(message: StoredMessage) {
  return (
    Array.isArray(message.parts) &&
    message.parts.some(
      (part) =>
        part !== null &&
        typeof part === "object" &&
        (part as { state?: unknown }).state === "approval-requested"
    )
  );
}

/**
 * Where a new operator note goes in the stored transcript. The AI SDK only
 * answers an approval from the final message, and a running turn keeps
 * rewriting its assistant message in place, so a note never lands after the
 * current turn's assistant message while that turn is running or waiting on an
 * approval: it goes just before it. Otherwise it is appended. Returns null when
 * the note is already stored.
 */
export function placeOperatorCommandMessage<T extends StoredMessage>(
  messages: T[],
  message: T,
  options: { turnActive: boolean }
): T[] | null {
  if (messages.some((entry) => entry.id === message.id)) return null;
  const lastUser = messages.findLastIndex((entry) => entry.role === "user");
  const lastAssistant = messages.findLastIndex(
    (entry) => entry.role === "assistant"
  );
  const heldByTurn =
    lastAssistant > lastUser &&
    (options.turnActive || hasPendingApproval(messages[lastAssistant]));
  if (!heldByTurn) return [...messages, message];
  return [
    ...messages.slice(0, lastAssistant),
    message,
    ...messages.slice(lastAssistant),
  ];
}

/**
 * Inference-only projection. Providers reject system messages after the
 * conversation starts, so an operator note reaches the model as user-role
 * context. The stored transcript keeps the system role, which the timeline and
 * the continuation fence (latest user message) both ignore.
 */
export function operatorCommandsForModel<T extends UIMessage>(
  messages: T[]
): T[] {
  return messages.map((message) =>
    isOperatorCommandMessage(message)
      ? ({
          id: message.id,
          role: "user",
          parts: message.parts.filter((part) => part.type === "text"),
        } as T)
      : message
  );
}

/** Operator commands recorded in these messages, oldest first. */
export function collectOperatorCommands(
  messages: UIMessage[]
): OperatorCommandRecord[] {
  return messages.flatMap((message) => {
    if (message.role !== "system") return [];
    const record = readOperatorCommand(message.metadata);
    return record ? [record] : [];
  });
}
