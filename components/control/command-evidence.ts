import { redactSecretsInText } from "@/lib/ai-telemetry";
import type { CommandEvidence } from "@/lib/control/types";

const SHELL_TOOL = /(?:^|_)(?:bash|terminal_exec|run_command|command)(?:$|_)/i;

/** Tools that run a shell command; the same set the Agent commands drawer shows. */
export function isShellTool(toolName: string) {
  return SHELL_TOOL.test(toolName);
}

/**
 * The operator's own command and what it printed, with secrets redacted.
 * Stack traces, localhost URLs and provider errors are the point of a
 * command transcript, so the customer-facing failure sanitizer never runs
 * here.
 */
function shownText(value: unknown) {
  if (typeof value !== "string") return "";
  return redactSecretsInText(value).trimEnd();
}

function asRecord(value: unknown) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

// Timelines are rebuilt on every streamed chunk. A finished output keeps its
// object identity, so its redaction runs once per tool and command that
// produced it. Unfinished outputs may still change and are never cached.
const evidenceCache = new WeakMap<
  object,
  Map<string, CommandEvidence | null>
>();

function buildEvidence(
  toolName: string,
  input: unknown,
  output: unknown
): CommandEvidence | null {
  if (!isShellTool(toolName)) return null;
  const command = shownText(asRecord(input)?.command).trim();
  if (!command) return null;
  const result = asRecord(output);
  const exitCode = result?.exitCode ?? result?.exit_code;
  return {
    command,
    ...(typeof exitCode === "number" ? { exitCode } : {}),
    stdout: shownText(
      typeof output === "string" ? output : (result?.stdout ?? result?.output)
    ),
    stderr: shownText(result?.stderr),
  };
}

/**
 * The command a shell tool ran and what it printed, redacted for display.
 * Spread into a timeline event: other tools contribute nothing.
 */
export function commandFields(
  toolName: string,
  input: unknown,
  output: unknown,
  finished = false
): { command?: CommandEvidence } {
  const holder = finished ? asRecord(output) : null;
  const command = asRecord(input)?.command;
  const key = `${toolName}\u0000${typeof command === "string" ? command : ""}`;
  const entries = holder ? evidenceCache.get(holder) : undefined;
  let evidence = entries?.get(key);
  if (evidence === undefined) {
    evidence = buildEvidence(toolName, input, output);
    if (holder)
      evidenceCache.set(holder, (entries ?? new Map()).set(key, evidence));
  }
  return evidence ? { command: evidence } : {};
}

/**
 * stdout and stderr in reading order: a failure leads with stderr. The
 * failure card passes its failure detail (which ends with stderr) as stderr.
 */
export function commandOutput(command: CommandEvidence, failed: boolean) {
  const streams =
    failed || (command.exitCode ?? 0) !== 0
      ? [command.stderr, command.stdout]
      : [command.stdout, command.stderr];
  return streams.filter(Boolean).join("\n");
}
