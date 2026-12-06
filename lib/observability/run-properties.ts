import { formatDollars } from "./observe-format";

const ACTIVE = new Set(["pending", "running", "awaiting_input"]);
const HARNESS_LABELS: Record<string, string> = {
  mogplex: "Mogplex",
  native: "Mogplex",
  claude: "Claude Code",
  "claude-code": "Claude Code",
  claude_code: "Claude Code",
  codex: "Codex",
};

/**
 * The inspector's cost line: dollars to the cent, "so far" while the run is
 * active, "partial" for a run that stopped short of success with recorded
 * spend, a dash when nothing is recorded.
 */
export function runCostLabel(
  status: string,
  costUsd: number | null | undefined
) {
  if (costUsd == null) return "—";
  if (ACTIVE.has(status)) return `${formatDollars(costUsd)} so far`;
  // Nothing spent is nothing partial: a run cancelled before it started reads $0.00.
  if (status === "success" || costUsd === 0) return formatDollars(costUsd);
  return `${formatDollars(costUsd)} partial`;
}

/** "Elapsed 1m 52s at update · attempt 1" while active, "Duration 1m 10s · attempt 1" once done. */
export function runElapsed(status: string, duration: string, attempts: number) {
  const active = ACTIVE.has(status);
  return {
    label: active ? "Elapsed" : "Duration",
    value: `${duration}${active ? " at update" : ""} · attempt ${Math.max(1, attempts)}`,
  };
}

/** A display name for the harness an agent run recorded, or null when the run has none. */
export function runHarnessLabel(
  metadata: Record<string, unknown> | null | undefined
) {
  const harness = metadata?.harness;
  if (typeof harness !== "string" || !harness.trim()) return null;
  // Own keys only: a stored "constructor" must not resolve through the prototype.
  const key = harness.trim().toLowerCase();
  return Object.hasOwn(HARNESS_LABELS, key)
    ? HARNESS_LABELS[key]
    : harness.trim();
}
