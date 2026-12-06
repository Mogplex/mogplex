import { getStartConfig } from "@/lib/flows/graph";
import { FLOW_RUN_ACTIVITY_DAYS } from "@/lib/flows/run-activity";
import { eventLabel } from "@/lib/flows/graph-helpers";
import {
  resolveTriggerInstallationIds,
  resolveTriggerScope,
  triggerCoversInstallation,
} from "@/lib/flows/trigger-accounts";
import type { Flow, FlowGraph } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Where an automation is in its publish lifecycle. */
export type AutomationLifecycle = "live" | "paused" | "draft";

/** The list's segmented filter. "attention" cuts across the lifecycle. */
export type AutomationListFilter =
  | "all"
  | "live"
  | "draft"
  | "paused"
  | "attention";

export const AUTOMATION_LIST_FILTERS: ReadonlyArray<{
  value: AutomationListFilter;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "live", label: "Live" },
  { value: "draft", label: "Draft" },
  { value: "paused", label: "Paused" },
  { value: "attention", label: "Needs attention" },
];

type ListFlow = Pick<
  Flow,
  "id" | "name" | "status" | "published_version_id" | "draft_graph"
> &
  Partial<
    Pick<
      Flow,
      | "description"
      | "source_kind"
      | "installation_id"
      | "published_version"
      | "last_run_status"
      | "last_run_started_at"
      | "failed_24h"
      | "start_failed_24h"
      | "last_run_repairable"
      | "cost_7d_usd"
    >
  >;

export function automationLifecycle(flow: ListFlow): AutomationLifecycle {
  if (flow.status === "active") return "live";
  return flow.published_version_id ? "paused" : "draft";
}

/**
 * A published automation needs attention when its latest run failed in the
 * last seven days, a run
 * failed or could not start in the last 24 hours, or its latest run is stuck
 * and repairable. Drafts never run on their own, so they never qualify.
 */
export function automationNeedsAttention(
  flow: ListFlow,
  now = Date.now()
): boolean {
  if (automationLifecycle(flow) === "draft") return false;
  return (
    failedWithinActivityWindow(flow, now) ||
    (flow.failed_24h ?? 0) > 0 ||
    (flow.start_failed_24h ?? 0) > 0 ||
    flow.last_run_repairable === true
  );
}

/**
 * A failed latest run counts while it is inside the list's seven-day window;
 * an automation left failing for longer than that is history, not trouble.
 */
function failedWithinActivityWindow(flow: ListFlow, now: number) {
  if (flow.last_run_status !== "failed" || !flow.last_run_started_at) {
    return false;
  }
  const startedAt = Date.parse(flow.last_run_started_at);
  return now - startedAt <= FLOW_RUN_ACTIVITY_DAYS * DAY_MS;
}

/** The kit status glyph a list row leads with (`components/kit/status-icon.tsx`). */
export type AutomationRowIcon =
  | "done"
  | "warn"
  | "fail"
  | "run"
  | "paused"
  | "queued"
  | "draft";

/**
 * The glyph for a latest run's status: done, failed or running, and a dashed
 * ring when there is none yet (or it was cancelled).
 */
export function runOutcomeIcon(
  status: string | null | undefined
): AutomationRowIcon {
  switch (status) {
    case "success":
      return "done";
    case "failed":
      return "fail";
    case "running":
    case "pending":
      return "run";
    default:
      return "queued";
  }
}

/**
 * A row's status glyph: a failure or a warning while it needs attention,
 * the latest run's outcome while live (a dashed ring before its first run),
 * otherwise paused or draft.
 */
export function automationRowIcon(
  flow: ListFlow,
  now = Date.now()
): AutomationRowIcon {
  if (automationNeedsAttention(flow, now)) {
    return flow.last_run_status === "failed" ? "fail" : "warn";
  }
  const lifecycle = automationLifecycle(flow);
  // Deliberate: a failure older than the attention window keeps the row in
  // Live, but its glyph still reports that the latest run failed.
  return lifecycle === "live"
    ? runOutcomeIcon(flow.last_run_status)
    : lifecycle;
}

function matchesFilter(flow: ListFlow, filter: AutomationListFilter) {
  switch (filter) {
    case "all":
      return true;
    case "attention":
      return automationNeedsAttention(flow);
    default:
      return automationLifecycle(flow) === filter;
  }
}

export function automationListCounts(flows: readonly ListFlow[]) {
  const counts: Record<AutomationListFilter, number> = {
    all: flows.length,
    live: 0,
    draft: 0,
    paused: 0,
    attention: 0,
  };
  let costLast7dUsd = 0;
  for (const flow of flows) {
    counts[automationLifecycle(flow)] += 1;
    if (automationNeedsAttention(flow)) counts.attention += 1;
    costLast7dUsd += flow.cost_7d_usd ?? 0;
  }
  return { counts, costLast7dUsd };
}

/** A connected GitHub account, as search matches it by login. */
export type AutomationSearchAccount = {
  installationId: number;
  login: string;
  accountType?: string | null;
};

/**
 * Filters by the segmented control, then by a case-insensitive search over
 * name, description, trigger, scoped repositories, and the logins of the
 * connected GitHub accounts the trigger runs for.
 */
export function filterAutomations<T extends ListFlow>(
  flows: readonly T[],
  filter: AutomationListFilter,
  query: string,
  accounts: readonly AutomationSearchAccount[] = []
): T[] {
  const needle = query.trim().toLowerCase();
  return flows.filter((flow) => {
    if (!matchesFilter(flow, filter)) return false;
    if (!needle) return true;
    return [
      flow.name,
      flow.description ?? "",
      automationTriggerLabel(flow),
      ...searchableRepos(flow),
      ...searchableAccounts(flow, accounts),
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

function flowGraph(flow: ListFlow) {
  return flow.published_version?.graph ?? flow.draft_graph ?? null;
}

function graphRepos(graph: FlowGraph | null | undefined): string[] {
  return graph ? (getStartConfig(graph)?.filter?.repos ?? []) : [];
}

function scopedRepos(flow: ListFlow): string[] {
  return graphRepos(flowGraph(flow));
}

/** The repositories the automation's trigger is limited to; empty means every repository it can see. */
export function automationRepositories(flow: ListFlow): string[] {
  return scopedRepos(flow);
}

/** The graph the automation runs: its published version, else its draft. */
export function automationGraph(flow: ListFlow): FlowGraph | null {
  return flowGraph(flow);
}

/**
 * Search finds an automation by the repositories it runs on now and by the
 * ones its unpublished draft is being moved to.
 */
function searchableRepos(flow: ListFlow): string[] {
  return [
    ...graphRepos(flow.published_version?.graph),
    ...graphRepos(flow.draft_graph),
  ];
}

/**
 * Logins of the connected accounts whose deliveries start this automation,
 * in its published or draft trigger. A trigger for every account matches
 * every login, the same as webhook routing.
 */
function searchableAccounts(
  flow: ListFlow,
  accounts: readonly AutomationSearchAccount[]
): string[] {
  if (accounts.length === 0) return [];
  const starts = [flow.published_version?.graph, flow.draft_graph].flatMap(
    (graph) => (graph ? [getStartConfig(graph)] : [])
  );
  return accounts
    .filter((account) =>
      starts.some((start) =>
        triggerCoversInstallation(
          resolveTriggerInstallationIds(start, flow.installation_id),
          account.installationId,
          {
            scope: resolveTriggerScope(start),
            accountType: account.accountType,
          }
        )
      )
    )
    .map((account) => account.login);
}

/** "GitHub · PR opened", "Dependabot PR", "Schedule", "Slack mention", ... */
export function automationTriggerLabel(flow: ListFlow): string {
  const graph = flowGraph(flow);
  const start = graph ? getStartConfig(graph) : null;
  if (!start) return "No trigger";
  if (start.filter?.authorFilter === "dependabot_only") return "Dependabot PR";
  const label = eventLabel(start.event) ?? start.event;
  return flow.source_kind === "github" ? `GitHub · ${label}` : label;
}

/**
 * The secondary line under an automation's name: version, node count, and
 * where it runs ("v2 · 3 nodes · acme/web", "draft · 2 nodes · 4 repos").
 */
export function automationSummaryLine(
  flow: ListFlow,
  accountLabel?: string | null
): string {
  const graph = flowGraph(flow);
  const version = flow.published_version?.version_number;
  const nodeCount = graph?.nodes.length ?? 0;
  const repos = scopedRepos(flow);
  const where =
    repos.length === 1
      ? repos[0]
      : repos.length > 1
        ? `${repos.length} repos`
        : (accountLabel ?? null);
  return [
    version ? `v${version}` : "draft",
    `${nodeCount} node${nodeCount === 1 ? "" : "s"}`,
    where,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "$0.18" for list cells; sub-cent values keep enough digits to be nonzero. */
export function formatRunCostUsd(cost: number | null | undefined): string {
  if (cost === null || cost === undefined || !Number.isFinite(cost)) {
    return "—";
  }
  if (cost === 0) return "$0.00";
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

const NAME_SEPARATOR = " · ";

/**
 * "PR review · blackbox" → base "PR review", suffix "blackbox". The header
 * truncates the suffix first so the name itself stays readable.
 */
export function splitAutomationName(name: string): {
  base: string;
  suffix: string | null;
} {
  const index = name.indexOf(NAME_SEPARATOR);
  if (index <= 0) return { base: name, suffix: null };
  return {
    base: name.slice(0, index),
    suffix: name.slice(index + NAME_SEPARATOR.length),
  };
}
