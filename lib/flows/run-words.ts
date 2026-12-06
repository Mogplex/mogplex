import {
  runOutcomeIcon,
  type AutomationRowIcon,
} from "@/lib/flows/automation-list";
import { timeAgo } from "@/lib/observability/formatters";

/** Counters a trigger or assignment row may carry about its recent runs. */
export type RunActivityCounts = {
  failed_24h?: number | null;
  running_count?: number | null;
  pending_count?: number | null;
  suppressed_24h?: number | null;
  deferred_24h?: number | null;
};

/** Recent activity worth a word in a row's second line, in reading order. */
export function activityCounts(counts: RunActivityCounts): string[] {
  const parts: string[] = [];
  if (counts.failed_24h) parts.push(`${counts.failed_24h} failed / 24h`);
  if (counts.running_count) parts.push(`${counts.running_count} running`);
  if (counts.pending_count) parts.push(`${counts.pending_count} pending`);
  if (counts.suppressed_24h)
    parts.push(`${counts.suppressed_24h} suppressed / 24h`);
  if (counts.deferred_24h) parts.push(`${counts.deferred_24h} deferred / 24h`);
  return parts;
}

/**
 * The latest run in words: "4m ago · failed", the status alone before the run
 * has a start time, or "never run".
 */
export function lastRunWords(
  status: string | null | undefined,
  startedAt: string | null | undefined
): string {
  const word = status === "success" ? "ok" : status;
  if (!startedAt) return word ?? "never run";
  return `${timeAgo(startedAt)} · ${word ?? "queued"}`;
}

/**
 * The status glyph and its spoken name for a trigger or assignment row:
 * paused while disabled, otherwise the latest run's outcome, except that a
 * healthy last run with failures in the last 24 hours warns.
 */
export function runRowStatus(input: {
  enabled: boolean;
  status: string | null | undefined;
  counts: RunActivityCounts;
}): { state: AutomationRowIcon; label: string } {
  if (!input.enabled) return { state: "paused", label: "Disabled" };
  const outcome = runOutcomeIcon(input.status);
  if (
    outcome === "done" &&
    (input.counts.failed_24h || input.counts.suppressed_24h)
  ) {
    return { state: "warn", label: "Last run ok, failures in the last 24h" };
  }
  return {
    state: outcome,
    label: `Last run ${input.status === "success" ? "ok" : (input.status ?? "none")}`,
  };
}
