import { flowAgentHarnessLabel } from "@/lib/flows/graph-helpers";
import { formatRunClock } from "@/lib/flows/node-presentation";
import { formatRunCostUsd } from "@/lib/flows/automation-list";
import {
  isRecord,
  toOptionalTrimmedString,
} from "@/lib/flows/run-presentation-parsing";
import type {
  FlowAgentHarness,
  FlowGraph,
  FlowRunActivityDay,
  FlowRunRecord,
} from "@/lib/types";

/** Runs in the seven-day window. */
export function automationRunsLast7d(
  days: readonly FlowRunActivityDay[] | undefined
): number {
  return (days ?? []).reduce((sum, day) => sum + day.total, 0);
}

/** "98.2%" of the window's runs that did not fail; "—" when nothing ran. */
export function formatAutomationSuccessRate(
  days: readonly FlowRunActivityDay[] | undefined
): string {
  const total = automationRunsLast7d(days);
  if (total === 0) return "—";
  const failed = (days ?? []).reduce((sum, day) => sum + day.failed, 0);
  const rate = ((total - failed) / total) * 100;
  return `${Number.isInteger(rate) ? rate : rate.toFixed(1)}%`;
}

/** "~$0.31 / run · ~1m 48s", either half alone, or "—" when neither is known. */
export function formatAutomationAverageRun(
  avgCostUsd: number | null | undefined,
  avgDurationMs: number | null | undefined
): string {
  const cost =
    avgCostUsd === null || avgCostUsd === undefined
      ? null
      : `~${formatRunCostUsd(avgCostUsd)} / run`;
  const duration = formatRunClock(avgDurationMs);
  const parts = [cost, duration ? `~${duration}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

/** "acme/web", "4 repos", "All in acme", or "—" with no account to name. */
export function formatAutomationRepositories(
  repos: readonly string[],
  accountLabel: string | null | undefined
): string {
  if (repos.length === 1) return repos[0];
  if (repos.length > 1) return `${repos.length} repos`;
  return accountLabel ? `All in ${accountLabel}` : "—";
}

/**
 * What the automation's agent steps run on: the harness and model when every
 * agent step agrees, a count when they differ, null with no agent steps. A
 * Mogplex step without a model override uses the account default, the
 * inspector's "Default from settings"; Claude Code and Codex pick their own.
 */
export function automationAgentRuntime(graph: FlowGraph | null | undefined): {
  harness: string | null;
  model: string | null;
} {
  const agents = (graph?.nodes ?? []).flatMap((node) =>
    node.type === "agent" ? [node.data] : []
  );
  if (agents.length === 0) return { harness: null, model: null };
  const harnesses = new Set<FlowAgentHarness>(
    agents.map((agent) => agent.harness ?? "mogplex")
  );
  const models = new Set(
    agents.map(
      (agent) =>
        agent.modelOverride ||
        ((agent.harness ?? "mogplex") === "mogplex"
          ? "Default from settings"
          : "Harness default")
    )
  );
  return {
    harness:
      harnesses.size === 1
        ? flowAgentHarnessLabel([...harnesses][0])
        : `${harnesses.size} harnesses`,
    model: models.size === 1 ? [...models][0] : `${models.size} models`,
  };
}

const PULL_REQUEST_URL =
  /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues)\/\d+/;

const RUN_SOURCE_WORDS: Record<string, string> = {
  schedule: "Schedule",
  cron: "Schedule",
  api: "API",
  manual: "Manual",
  manual_retry: "Manual",
  test: "Manual",
  push: "Push",
  webhook: "Webhook",
  flow: "Run",
};

function positiveInteger(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function runSourceWords(
  run: Pick<FlowRunRecord, "source_type" | "source_kind">
): string {
  if (run.source_kind === "manual_retry") return "Manual";
  const sourceType = run.source_type.trim().toLowerCase();
  // Own keys only, so a value like "constructor" falls back to the words.
  if (Object.hasOwn(RUN_SOURCE_WORDS, sourceType)) {
    return RUN_SOURCE_WORDS[sourceType];
  }
  const words = sourceType.replaceAll(/[._]/g, " ");
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Run";
}

function runRepoName(
  run: Pick<FlowRunRecord, "repo">,
  metadata: Record<string, unknown>
): string | null {
  return (
    toOptionalTrimmedString(run.repo?.full_name) ??
    toOptionalTrimmedString(metadata.pr_url)?.match(PULL_REQUEST_URL)?.[1] ??
    null
  );
}

/**
 * One line naming what a run worked on, as the automations-list card shows
 * it: `acme/web#1308 bump next 16.4.1` for a pull request or issue, else its
 * source in words and a short id (`Schedule · 9f3a21c`).
 */
export function automationRunLabel(
  run: Pick<
    FlowRunRecord,
    "id" | "repo" | "metadata" | "source_type" | "source_kind"
  >
): string {
  const metadata = isRecord(run.metadata) ? run.metadata : {};
  const number =
    positiveInteger(metadata.pr_number) ??
    positiveInteger(metadata.issue_number);
  const repo = runRepoName(run, metadata);
  if (number === null || !repo) {
    return `${runSourceWords(run)} · ${run.id.slice(0, 7)}`;
  }
  const title =
    toOptionalTrimmedString(metadata.pr_title) ??
    toOptionalTrimmedString(metadata.issue_title);
  return title ? `${repo}#${number} ${title}` : `${repo}#${number}`;
}
