import { redactSecretsInText } from "@/lib/ai-telemetry";
import type { CommandEvidence } from "@/lib/control/types";
import { sanitizeObservabilityPayload } from "@/lib/observability/user-facing-errors";

const SHELL_TOOL = /(?:^|_)(?:bash|terminal_exec|run_command|command)(?:$|_)/i;

/** Tools that run a shell command; the same set the Agent commands drawer shows. */
export function isShellTool(toolName: string) {
  return SHELL_TOOL.test(toolName);
}

function shownText(value: unknown) {
  if (typeof value !== "string") return "";
  return redactSecretsInText(
    sanitizeObservabilityPayload(value, "TOOL", "control-timeline")
  ).trimEnd();
}

function asRecord(value: unknown) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

// Timelines are rebuilt on every streamed chunk; finished outputs keep their
// object identity, so their redaction runs once.
const evidenceCache = new WeakMap<object, CommandEvidence | null>();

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
  output: unknown
): { command?: CommandEvidence } {
  const key = asRecord(output);
  let evidence = key ? evidenceCache.get(key) : undefined;
  if (evidence === undefined) {
    evidence = buildEvidence(toolName, input, output);
    if (key) evidenceCache.set(key, evidence);
  }
  return evidence ? { command: evidence } : {};
}

/** stdout and stderr in reading order: a failure leads with stderr. */
export function commandOutput(command: CommandEvidence, failed: boolean) {
  const streams =
    failed || (command.exitCode ?? 0) !== 0
      ? [command.stderr, command.stdout]
      : [command.stdout, command.stderr];
  return streams.filter(Boolean).join("\n");
}
