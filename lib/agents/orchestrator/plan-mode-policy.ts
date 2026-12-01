import { isPlanModeReadOnlyCommand } from "@/lib/control/plan-mode-command";

export function extractCommand(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const command = (input as { command?: unknown }).command;
  return typeof command === "string" && command.trim() ? command : null;
}

const APPROVAL_NOTE =
  'Save or update the plan with plan_mission steps and wait: the operator approves it with "Approve plan and build", which switches the session to Build.';

function planModeRefusal(toolName: string) {
  const commandNote =
    toolName === "run_command"
      ? " Only read-only commands run in Plan mode (for example ls, cat, grep, git status, git diff, git log), with plain arguments and no redirection."
      : "";
  return `Plan mode blocks the ${toolName} tool because it can change files or state.${commandNote} ${APPROVAL_NOTE}`;
}

function carriesTasks(input: unknown) {
  return Boolean(
    input &&
    typeof input === "object" &&
    (input as { tasks?: unknown }).tasks !== undefined
  );
}

type PlanModeDenial = {
  allowed: false;
  reason: "policy_violation";
  summary: string;
};

/**
 * Plan mode permits one state change, saving the session plan's steps, plus
 * shell commands that only read. Delegation tasks and every other mutating
 * tool are hard-denied with a refusal the agent sees as the tool result.
 */
export function planModeDenial(
  toolName: string,
  input: unknown
): PlanModeDenial | null {
  if (toolName === "plan_mission") {
    if (!carriesTasks(input)) return null;
    return {
      allowed: false,
      reason: "policy_violation",
      summary: `Plan mode saves only the plan's steps; delegation tasks create work and wait for Build. Call plan_mission again with steps and no tasks. ${APPROVAL_NOTE}`,
    };
  }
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

/**
 * Connection tools (MCP servers, API toolsets) sit outside the registry and
 * can change external systems, so Plan mode refuses all of them.
 */
export function planModeConnectionDenial(toolName: string) {
  return {
    status: "policy_denied" as const,
    tool: toolName,
    reason: "policy_violation" as const,
    summary: `Plan mode blocks connection tools such as ${toolName} because they can change external systems. ${APPROVAL_NOTE}`,
  };
}
