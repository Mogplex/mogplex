import type { MogplexApiRunStatus } from "@/lib/mogplex-api/runs-types";

export type RunStatusPresentation =
  | { kind: "loading"; running: false }
  | { kind: "unavailable"; label: string; running: false }
  | { kind: "resolved"; label: string; running: boolean };

const LABELS: Record<MogplexApiRunStatus, string> = {
  pending: "Agent is working",
  streaming: "Agent is working",
  success: "Agent finished",
  failed: "Run failed",
  cancelled: "Run cancelled",
  awaiting_input: "Waiting for input",
};

/**
 * Present a recorded run's status. An unknown status is never shown as
 * running: until the run snapshot arrives, the caller renders a neutral
 * placeholder, and a failed first load says the status is unavailable.
 */
export function presentRunStatus(
  status: MogplexApiRunStatus | null,
  loadFailed: boolean
): RunStatusPresentation {
  if (status === null)
    return loadFailed
      ? { kind: "unavailable", label: "Run status unavailable", running: false }
      : { kind: "loading", running: false };
  return {
    kind: "resolved",
    label: LABELS[status],
    running: status === "pending" || status === "streaming",
  };
}
