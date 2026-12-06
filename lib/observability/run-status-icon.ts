import type { StatusIconState } from "@/components/kit/status-icon";

/**
 * The status glyph for a run: a half-filled ring while it runs, an
 * exclamation when it waits on a person, a dashed ring while queued, a pause
 * once cancelled, a check or a cross at the verdict. An unknown status reads
 * as needing a look.
 */
export function runStatusIcon(
  status: string,
  waiting = false
): StatusIconState {
  if (waiting || status === "awaiting_input") return "warn";
  switch (status) {
    case "running":
      return "run";
    case "pending":
      return "queued";
    case "success":
      return "done";
    case "failed":
      return "fail";
    case "cancelled":
      return "paused";
    default:
      return "warn";
  }
}
