import type {
  FlowAgentHarness,
  FlowAgentNodeRole,
  FlowNodeRun,
  FlowRunRecord,
} from "@/lib/types";
import { flowAgentHarnessLabel } from "./graph-helpers";

/**
 * How a node is drawn. selected comes from the canvas selection; fail, done
 * and skip come from a run being replayed; ghost marks a proposed node that is
 * not part of the graph yet, and removed and changed mark the nodes a
 * proposal or a version diff would delete or rewrite.
 */
export type FlowNodeVariant =
  | "default"
  | "fail"
  | "done"
  | "skip"
  | "ghost"
  | "removed"
  | "changed";

export const FLOW_NODE_VARIANTS: readonly FlowNodeVariant[] = [
  "default",
  "fail",
  "done",
  "skip",
  "ghost",
  "removed",
  "changed",
];

export type FlowNodeLastRun = {
  status: FlowNodeRun["status"];
  durationMs: number | null;
  costUsd: number | null;
};

/** Compact clock duration: 48s, 1m 04s, 2h 05m. */
export function formatRunClock(durationMs: number | null | undefined) {
  if (
    typeof durationMs !== "number" ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return null;
  }
  const totalSeconds = Math.round(durationMs / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) {
    return `${minutes}m ${String(totalSeconds % 60).padStart(2, "0")}s`;
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Dollar cost to the cent; anything above zero but under a cent says so. */
export function formatRunCost(costUsd: number | null | undefined) {
  if (typeof costUsd !== "number" || !Number.isFinite(costUsd) || costUsd < 0) {
    return null;
  }
  if (costUsd > 0 && costUsd < 0.01) return "<$0.01";
  return `$${costUsd.toFixed(2)}`;
}

/** "1m 04s · $0.18", or whichever half is known. */
export function formatRunMetrics(
  durationMs: number | null | undefined,
  costUsd: number | null | undefined
) {
  return [formatRunClock(durationMs), formatRunCost(costUsd)]
    .filter(Boolean)
    .join(" · ");
}

/** Run duration from the recorded value, or from its start and end times. */
export function runDurationMs(
  run: Pick<FlowRunRecord, "duration_ms" | "started_at" | "completed_at">
) {
  if (typeof run.duration_ms === "number") return run.duration_ms;
  if (!run.started_at || !run.completed_at) return null;
  const elapsed = Date.parse(run.completed_at) - Date.parse(run.started_at);
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null;
}

/**
 * What a node's footer shows for the latest run. Node runs record duration
 * but not cost, so cost is null until a per-node cost is recorded.
 */
export function nodeLastRun(
  run: Pick<FlowRunRecord, "node_runs"> | null | undefined,
  nodeId: string
): FlowNodeLastRun | null {
  const nodeRun = run?.node_runs.findLast(
    (candidate) => candidate.node_id === nodeId
  );
  if (!nodeRun) return null;
  return {
    status: nodeRun.status,
    durationMs: nodeRun.duration_ms,
    costUsd: null,
  };
}

/** The repositories an automation's writes land in, as one short label. */
export function repositoryScopeLabel(repos: string[] | undefined) {
  if (!repos || repos.length === 0) return "trigger repo";
  if (repos.length === 1) return repos[0];
  return `${repos[0]} +${repos.length - 1}`;
}

const ROLE_WRITES: Record<FlowAgentNodeRole, string> = {
  review: "writes review",
  edit: "writes commits",
  triage: "writes reply",
  task: "writes PR",
};

export type AgentContractInput = {
  harness: FlowAgentHarness;
  role: FlowAgentNodeRole;
  modelOverride?: string | null;
  agentModel?: string | null;
  skillCount: number | null;
  repos?: string[];
};

export type AgentContract = {
  runtime: string;
  model: string | null;
  skills: number | null;
  writes: { verb: string; target: string };
};

/**
 * The one-line contract on an agent node: where it runs, on which model, with
 * how many skills, and what it writes where.
 */
export function agentNodeContract(input: AgentContractInput): AgentContract {
  const model =
    input.modelOverride ||
    (input.harness === "mogplex" ? input.agentModel || "default model" : null);
  return {
    runtime: flowAgentHarnessLabel(input.harness),
    model,
    skills: input.skillCount,
    writes: {
      verb: ROLE_WRITES[input.role],
      target: repositoryScopeLabel(input.repos),
    },
  };
}

export type FlowRunStripSummary = {
  steps: number;
  durationMs: number | null;
  costUsd: number | null;
};

/** The numbers the collapsed runs strip prints for a run. */
export function summarizeRunForStrip(
  run: Pick<
    FlowRunRecord,
    "node_runs" | "duration_ms" | "started_at" | "completed_at" | "cost_usd"
  >
): FlowRunStripSummary {
  return {
    steps: run.node_runs.filter((nodeRun) => nodeRun.status !== "skipped")
      .length,
    durationMs: runDurationMs(run),
    costUsd: typeof run.cost_usd === "number" ? run.cost_usd : null,
  };
}
