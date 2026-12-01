import { isPlanModeReadOnlyCommand } from "@/lib/control/plan-mode-command";

export function extractCommand(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const command = (input as { command?: unknown }).command;
  return typeof command === "string" && command.trim() ? command : null;
}

function planModeRefusal(toolName: string) {
  const commandNote =
    toolName === "run_command"
      ? " Only read-only commands run in Plan mode (for example ls, cat, grep, git status, git diff, git log)."
      : "";
  return `Plan mode blocks the ${toolName} tool because it can change files or state.${commandNote} Save or update the plan with plan_mission steps and wait: the operator approves it with "Approve plan and build", which switches the session to Build.`;
}

/**
 * Plan mode permits one state change, persisting the plan itself, plus shell
 * commands that only read. Every other mutating tool is hard-denied with a
 * refusal the agent sees as the tool result.
 */
export function planModeDenial(
  toolName: string,
  input: unknown
): { allowed: false; reason: "policy_violation"; summary: string } | null {
  if (toolName === "plan_mission") return null;
  if (
    toolName === "run_command" &&
    isPlanModeReadOnlyCommand(extractCommand(input))
  )
    return null;
  return {
    allowed: false,
    reason: "policy_violation",
    summary: planModeRefusal(toolName),
  };
}
