import type { UIMessage } from "ai";
import { redactSecretsInText } from "@/lib/ai-telemetry";
import {
  buildTerminalActivityEntries,
  type TerminalActivityEntry,
} from "./activity-stream";
import {
  operatorCommandStatus,
  readOperatorCommand,
} from "./operator-commands";

export type CommandsTabEntry = Omit<TerminalActivityEntry, "exitCode"> & {
  source: "agent" | "operator";
  exitCode?: number | null;
  durationMs?: number | null;
};

/** The live state the drawer holds for a command started in this browser. */
export type LiveOperatorCommandView = {
  id: string;
  command: string;
  state: "running" | "done" | "failed";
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
              state:
                operatorCommandStatus(record) === "passed" ? "done" : "failed",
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
