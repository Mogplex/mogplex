import type { JobRunStartSource } from "@/lib/job-runs";
import type { FlowAgentNodeRole } from "@/lib/types";

export function toOptionalTrimmedString(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function readNodeRunRole(output: unknown): FlowAgentNodeRole | null {
  if (!isRecord(output)) return null;
  const role = output.role;
  return role === "review" ||
    role === "edit" ||
    role === "triage" ||
    role === "task"
    ? role
    : null;
}

export function readNodeRunSummary(output: unknown) {
  if (!isRecord(output) || typeof output.text !== "string") return null;
  return output.text;
}

const START_SOURCE_LABEL: Record<JobRunStartSource, string> = {
  webhook: "webhook",
  cron: "schedule",
  repair: "repair",
  manual_retry: "manual retry",
  queue_release: "queue release",
  api: "API",
};

/** How a run's latest start came about, in words: "manual retry", "schedule". */
export function formatJobRunStartSource(source: string) {
  // Own keys only, so a value like "constructor" falls back to the words.
  return Object.hasOwn(START_SOURCE_LABEL, source)
    ? START_SOURCE_LABEL[source as JobRunStartSource]
    : source.trim().replaceAll("_", " ");
}

export function formatRunSourceType(sourceType: string) {
  const normalized = sourceType.trim().toLowerCase();
  if (normalized === "pr_opened") return "PR OPENED";
  if (normalized === "api") return "API";
  return sourceType.trim().replaceAll("_", " ");
}
