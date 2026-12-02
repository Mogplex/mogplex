import { flowPayload } from "./flows-pane-theme-fixtures";

type ListFlowOverrides = Record<string, unknown>;

const DAY_MS = 24 * 60 * 60 * 1000;

function startGraph(event: string, filter: Record<string, unknown> = {}) {
  return {
    ...flowPayload.draft_graph,
    nodes: flowPayload.draft_graph.nodes.map((node) =>
      node.type === "start"
        ? {
            ...node,
            data: { ...node.data, event, filter: { scope: "all", ...filter } },
          }
        : node
    ),
  };
}

/** One automation as `/api/flows` lists it, with its seven-day activity. */
export function listFlow(id: string, overrides: ListFlowOverrides = {}) {
  return {
    ...flowPayload,
    id,
    last_run_status: null,
    last_run_started_at: null,
    runs_7d: Array.from({ length: 7 }, () => ({ total: 0, failed: 0 })),
    cost_7d_usd: 0,
    avg_cost_per_run_usd: null,
    ...overrides,
  };
}

/**
 * Four automations covering each list state: live and healthy, live with a
 * failing latest run, paused, and a draft scoped to one repository.
 */
export function automationsListFixture(now = Date.now()) {
  const recent = new Date(now - 6 * 60 * 1000).toISOString();
  return [
    listFlow("flow-1", {
      name: "PR review",
      last_run_status: "success",
      last_run_started_at: recent,
      runs_7d: [3, 2, 4, 1, 2, 5, 3].map((total) => ({ total, failed: 0 })),
      cost_7d_usd: 8.4,
      avg_cost_per_run_usd: 0.42,
    }),
    listFlow("flow-failing", {
      name: "Dependabot triage",
      draft_graph: startGraph("pr_opened", { authorFilter: "dependabot_only" }),
      published_version: {
        ...flowPayload.published_version,
        graph: startGraph("pr_opened", { authorFilter: "dependabot_only" }),
      },
      last_run_status: "failed",
      last_run_started_at: new Date(now - DAY_MS / 2).toISOString(),
      failed_24h: 1,
      runs_7d: [
        { total: 1, failed: 0 },
        { total: 0, failed: 0 },
        { total: 2, failed: 1 },
        { total: 0, failed: 0 },
        { total: 0, failed: 0 },
        { total: 1, failed: 0 },
        { total: 1, failed: 1 },
      ],
      cost_7d_usd: 0.45,
      avg_cost_per_run_usd: 0.09,
    }),
    listFlow("flow-paused", {
      name: "Weekly repo health",
      source_kind: "schedule",
      status: "inactive",
      draft_graph: startGraph("schedule"),
      published_version: {
        ...flowPayload.published_version,
        graph: startGraph("schedule"),
      },
    }),
    listFlow("flow-draft", {
      name: "Docs sync",
      status: "inactive",
      published_version_id: null,
      published_version: null,
      draft_graph: startGraph("push", { repos: ["Mogplex/docs"] }),
    }),
  ];
}
