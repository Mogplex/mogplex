import type { Page } from "@playwright/test";
import type { FlowNodeRun, FlowRunRecord } from "../../../lib/types";
import { fulfillJson } from "./flows-pane-keyboard-fixtures";

type NodeRunInput = Pick<FlowNodeRun, "node_id" | "status"> &
  Partial<FlowNodeRun>;

/** A typed flow run with the fields the canvas, strip and inspector read. */
export function buildFlowRun(
  overrides: Partial<FlowRunRecord> & {
    id: string;
    nodeRuns?: NodeRunInput[];
  }
): FlowRunRecord {
  const { nodeRuns = [], ...rest } = overrides;
  const createdAt = rest.created_at ?? "2026-12-01T20:09:00.000Z";
  return {
    assignment_id: null,
    trigger_id: null,
    flow_id: "flow-1",
    flow_version_id: "version-1",
    runtime_provider: "trigger",
    runtime_run_id: `run_${rest.id}`,
    workflow_run_id: null,
    retry_of_job_run_id: null,
    status: "success",
    created_at: createdAt,
    started_at: createdAt,
    completed_at: "2026-12-01T20:10:12.000Z",
    input_tokens: 80,
    output_tokens: 40,
    cost_usd: 0.18,
    duration_ms: 72_000,
    error: null,
    start_attempts: 1,
    last_start_attempt_at: createdAt,
    last_start_error: null,
    last_start_source: "webhook",
    cancel_requested_at: null,
    cancelled_at: null,
    cancel_reason: null,
    cancel_error: null,
    metadata: { repo_full_name: "webrenew/blackbox", pr_number: 84 },
    source_kind: "flow",
    source_type: "pr_opened",
    repo: { id: "repo-1", full_name: "webrenew/blackbox" },
    agent: { id: null, name: null, slug: null },
    latest_ai_call: null,
    cancelable: false,
    repairable: false,
    requeueable: false,
    latest_dispatch_event: {
      id: `dispatch_${rest.id}`,
      event_kind: "control",
      metadata: null,
      outcome: "completed",
      reason: null,
      created_at: "2026-12-01T20:10:12.000Z",
    },
    ...rest,
    node_runs: nodeRuns.map((nodeRun, index) => ({
      id: `${rest.id}-node-${index}`,
      user_id: "user-1",
      job_run_id: rest.id,
      flow_id: "flow-1",
      flow_version_id: "version-1",
      node_type: "agent",
      node_label: nodeRun.node_id,
      started_at: createdAt,
      completed_at: createdAt,
      duration_ms: 64_000,
      error: null,
      output: null,
      created_at: createdAt,
      ...nodeRun,
    })),
  };
}

/** Serve `runs` as the selected flow's recent runs. */
export async function stubFlowRuns(page: Page, runs: FlowRunRecord[]) {
  await page.route(/\/api\/flows\/flow-1\/runs\?/, (route) =>
    fulfillJson(route, { runs })
  );
}

/**
 * Overlay render-only `display` facts on nodes of the stubbed flow, the way a
 * run replay or a proposed patch decorates them. Registered after
 * stubFlowsPage, so these routes take precedence.
 */
export async function stubFlowNodeDisplays(
  page: Page,
  getFlow: () => {
    draft_graph: {
      nodes: Array<{ id: string; data: Record<string, unknown> }>;
    };
  },
  displays: Record<string, Record<string, unknown>>
) {
  const decorated = () => {
    const flow = structuredClone(getFlow());
    for (const node of flow.draft_graph.nodes) {
      if (displays[node.id]) node.data.display = displays[node.id];
    }
    return flow;
  };
  await page.route("**/api/flows", (route) =>
    route.request().method() === "GET"
      ? fulfillJson(route, [decorated()])
      : route.fallback()
  );
  await page.route("**/api/flows/flow-1", (route) =>
    route.request().method() === "GET"
      ? fulfillJson(route, decorated())
      : route.fallback()
  );
}
