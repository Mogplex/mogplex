import type { UIMessage } from "ai";
import { redactSecretsInText } from "@/lib/ai-telemetry";
import {
  buildTerminalActivityEntries,
  type TerminalActivityEntry,
} from "./activity-stream";
import {
  formatDuration,
  operatorCommandStatus,
  readOperatorCommand,
} from "./operator-commands";

/**
 * "unconfirmed" is an operator command with no confirmed exit code (the stream
 * broke or was cancelled). It matches the timeline card, which never calls it
 * failed.
 */
export type CommandsTabState = TerminalActivityEntry["state"] | "unconfirmed";

const STORED_STATE = {
  passed: "done",
  failed: "failed",
  unconfirmed: "unconfirmed",
} as const satisfies Record<
  ReturnType<typeof operatorCommandStatus>,
  CommandsTabState
>;

/**
 * Agent rows (commands and sandbox events) keep the agent stream's states;
 * only operator commands can be unconfirmed. Sandbox rows are always agent
 * rows, so `kind === "sandbox"` narrows to the agent shape.
 */
export type CommandsTabEntry =
  | (TerminalActivityEntry & { source: "agent"; durationMs?: never })
  | (Omit<TerminalActivityEntry, "kind" | "exitCode" | "state"> & {
      source: "operator";
      kind: "command";
      state: CommandsTabState;
      exitCode?: number | null;
      durationMs?: number | null;
    });

/**
 * State of a command that finished in this browser. A command the server
 * refused never started, so it failed; one that started but ended without an
 * exit code is unconfirmed.
 */
export function finishedCommandState(
  exitCode: number | null,
  options: { started: boolean }
): CommandsTabState {
  if (!options.started) return "failed";
  if (exitCode === null) return "unconfirmed";
  return exitCode === 0 ? "done" : "failed";
}

/** The live state the drawer holds for a command started in this browser. */
export type LiveOperatorCommandView = {
  id: string;
  command: string;
  state: "running" | CommandsTabState;
  exitCode: number | null;
  durationMs: number | null;
  output: string;
};

function outputLines(text: string) {
  return redactSecretsInText(text)
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
}

function liveEntry(command: LiveOperatorCommandView): CommandsTabEntry {
  return {
    id: command.id,
    source: "operator",
    kind: "command",
    toolName: "operator_command",
    command: redactSecretsInText(command.command),
    sandboxId: null,
    state: command.state,
    lines: outputLines(command.output),
    exitCode: command.state === "running" ? undefined : command.exitCode,
    durationMs: command.durationMs,
  };
}

/**
 * Agent and operator commands in transcript order. A command still streaming
 * in this browser shows its live output, replacing its stored record; live
 * commands not yet stored follow at the end.
 */
export function buildCommandsTabEntries(
  messages: UIMessage[],
  live: LiveOperatorCommandView[]
): CommandsTabEntry[] {
  const liveById = new Map(live.map((command) => [command.id, command]));
  const entries: CommandsTabEntry[] = [];
  for (const message of messages) {
    if (message.role === "system") {
      const record = readOperatorCommand(message.metadata);
      if (!record) continue;
      const current = liveById.get(record.id);
      liveById.delete(record.id);
      entries.push(
        current
          ? liveEntry(current)
          : {
              id: record.id,
              source: "operator",
              kind: "command",
              toolName: "operator_command",
              command: redactSecretsInText(record.command),
              sandboxId: record.sandboxId,
              state: STORED_STATE[operatorCommandStatus(record)],
              lines: outputLines(
                [record.stdout, record.stderr, record.error ?? ""].join("\n")
              ),
              exitCode: record.exitCode,
              durationMs: record.durationMs,
            }
      );
      continue;
    }
    for (const entry of buildTerminalActivityEntries([message], {
      fullOutput: true,
    }))
      entries.push({ ...entry, source: "agent" });
  }
  for (const command of liveById.values()) entries.push(liveEntry(command));
  return entries;
}

/**
 * The closed terminal strip's count and one-line summary of the newest
 * command: `pnpm vitest run · exit 0 · 2.4s`. Sandbox rows are not commands.
 */
export function summarizeCommands(entries: CommandsTabEntry[]): {
  count: number;
  last: string | null;
} {
  let count = 0;
  let last: CommandsTabEntry | null = null;
  for (const entry of entries) {
    if (entry.kind !== "command") continue;
    count++;
    last = entry;
  }
  if (!last) return { count, last: null };
  const facts = [
    last.command,
    last.state === "running" ? "running" : null,
    typeof last.exitCode === "number" ? `exit ${last.exitCode}` : null,
    typeof last.durationMs === "number"
      ? formatDuration(last.durationMs)
      : null,
  ].filter(Boolean);
  return { count, last: facts.join(" · ") };
}
