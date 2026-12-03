import type { Page, Route } from "@playwright/test";
import type { FlowGraph, FlowNode } from "../../../lib/types";
import type { FlowVersionDetail } from "../../../lib/flows/version-summary";
import {
  flowPayload,
  fulfillJson,
  setupWorkflowsPage,
} from "./flows-pane-theme-fixtures";

function node(
  id: string,
  type: FlowNode["type"],
  x: number,
  y: number,
  data: Record<string, unknown>
): FlowNode {
  return { id, type, position: { x, y }, data } as FlowNode;
}

const start = node("start", "start", 120, 160, {
  label: "PR opened",
  event: "pr_opened",
});
const reviewer = node("agent-1", "agent", 400, 160, {
  label: "NEXTJS-REVIEWER",
  agentId: "agent-1",
});
const labelPr = node("label-pr", "action", 700, 160, {
  label: "Label reviewed PRs",
  operation: "github.update_labels",
  targetNumber: null,
  addLabels: ["reviewed"],
  removeLabels: [],
});
const done = node("end", "end", 1000, 160, { label: "Done" });

/** start → reviewer → label → done. */
export const patchDraftGraph: FlowGraph = {
  nodes: [start, reviewer, labelPr, done],
  edges: [
    { id: "edge-1", source: "start", target: "agent-1" },
    { id: "edge-2", source: "agent-1", target: "label-pr" },
    { id: "edge-3", source: "label-pr", target: "end" },
  ],
  viewport: { x: 0, y: 0, zoom: 1 },
};

const notifyOps = (message: string) =>
  node("notify-ops", "action", 700, 360, {
    label: "Notify #ops",
    operation: "slack.send_message",
    destination: "channel",
    teamId: "T-webrenew",
    channelId: "C-ops",
    channelName: "ops",
    message,
  });
const labelAttention = node("label-attention", "action", 1000, 360, {
  label: "Flag for attention",
  operation: "github.update_labels",
  targetNumber: null,
  addLabels: ["needs-attention"],
  removeLabels: [],
});

/** First proposal: post to #ops when the review fails, then flag the PR. */
export const notifyPatchGraph: FlowGraph = {
  ...patchDraftGraph,
  nodes: [
    ...patchDraftGraph.nodes,
    notifyOps("Review failed for {{trigger.pr_url}}. {{run.url}}"),
    labelAttention,
  ],
  edges: [
    ...patchDraftGraph.edges,
    {
      id: "assistant-e1",
      source: "agent-1",
      target: "notify-ops",
      sourceHandle: "error",
    },
    { id: "assistant-e2", source: "notify-ops", target: "label-attention" },
    { id: "assistant-e3", source: "label-attention", target: "end" },
  ],
};

const triage = node("triage-failure", "agent", 700, 360, {
  label: "Summarize the failure",
  agentId: "agent-1",
  role: "triage",
});

/** Refinement: triage the failure first, then notify with its summary. */
export const refinedPatchGraph: FlowGraph = {
  ...patchDraftGraph,
  nodes: [
    ...patchDraftGraph.nodes,
    triage,
    {
      ...notifyOps("{{triage.summary}} {{run.url}}"),
      position: { x: 1000, y: 360 },
    } as FlowNode,
    { ...labelAttention, position: { x: 1300, y: 360 } } as FlowNode,
  ],
  edges: [
    ...patchDraftGraph.edges,
    {
      id: "assistant-e1",
      source: "agent-1",
      target: "triage-failure",
      sourceHandle: "error",
    },
    { id: "assistant-e4", source: "triage-failure", target: "notify-ops" },
    { id: "assistant-e2", source: "notify-ops", target: "label-attention" },
    { id: "assistant-e3", source: "label-attention", target: "end" },
  ],
};

/** v1 posted a summary comment where the draft labels the PR, with a stricter reviewer. */
export const versionOneGraph: FlowGraph = {
  nodes: [
    start,
    {
      ...reviewer,
      data: {
        ...reviewer.data,
        label: "NEXTJS-REVIEWER (strict)",
        role: "review",
      },
    } as FlowNode,
    node("post-summary", "action", 700, 160, {
      label: "Post review summary",
      operation: "github.post_comment",
      targetNumber: null,
      body: "{{agent.summary}}",
    }),
    done,
  ],
  edges: [
    { id: "edge-1", source: "start", target: "agent-1" },
    { id: "edge-2", source: "agent-1", target: "post-summary" },
    { id: "edge-3", source: "post-summary", target: "end" },
  ],
  viewport: { x: 0, y: 0, zoom: 1 },
};

export const flowVersions: FlowVersionDetail[] = [
  {
    id: "version-2",
    flow_id: "flow-1",
    version_number: 2,
    graph: patchDraftGraph,
    created_at: "2026-11-30T18:20:00.000Z",
  },
  {
    id: "version-1",
    flow_id: "flow-1",
    version_number: 1,
    graph: versionOneGraph,
    created_at: "2026-11-24T09:05:00.000Z",
  },
];

export const patchFlowPayload = {
  ...flowPayload,
  name: "Webrenew PR Reviewer",
  published_version_id: "version-2",
  published_version: {
    id: "version-2",
    flow_id: "flow-1",
    version_number: 2,
    graph: patchDraftGraph,
    created_at: "2026-11-30T18:20:00.000Z",
  },
  draft_graph: patchDraftGraph,
};

/** One assistant turn as the chat route streams it: text, then the graph. */
export type AssistantTurn = {
  action?: "apply";
  summary: string;
  graph: FlowGraph | null;
};

function uiMessageStream(turn: AssistantTurn, index: number) {
  const chunks = [
    { type: "start", messageId: `assistant-${index}` },
    { type: "start-step" },
    { type: "text-start", id: `text-${index}` },
    { type: "text-delta", id: `text-${index}`, delta: turn.summary },
    { type: "text-end", id: `text-${index}` },
    { type: "finish-step" },
    ...(turn.graph || turn.action
      ? [
          {
            type: "data-flowAssistantResult",
            data: {
              action: turn.action,
              graph: turn.graph,
              summary: turn.summary,
              finalized: true,
              valid: true,
              errors: null,
            },
          },
        ]
      : []),
    {
      type: "finish",
      finishReason: "stop",
      messageMetadata: {
        flowAssistant: {
          summary: turn.summary,
          finalized: true,
          valid: true,
          errors: null,
        },
      },
    },
  ];
  return `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`;
}

/**
 * Stands in for the model: each request to the chat route answers with the
 * next scripted turn. Returns the request bodies so tests can read what the
 * composer sent.
 */
export async function stubAssistantTurns(page: Page, turns: AssistantTurn[]) {
  const requests: Array<{
    messages: Array<{ role: string; parts: unknown[] }>;
  }> = [];
  await page.route("**/api/flows/flow-1/chat", async (route: Route) => {
    const index = requests.length;
    requests.push(route.request().postDataJSON());
    const turn = turns[Math.min(index, turns.length - 1)];
    await route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
      body: uiMessageStream(turn, index),
    });
  });
  return requests;
}

/** A second automation to switch to, never published. */
export const otherFlowPayload = {
  ...flowPayload,
  id: "flow-2",
  name: "Nightly triage",
  published_version_id: null,
  published_version: null,
  draft_graph: patchDraftGraph,
};

/**
 * The editor on a flow with a live v2 and an older v1, Slack connected.
 * Saves land in the stub, so `getFlow()` is what the server would hold, and
 * `getOtherFlow()` what it would hold for the second automation.
 */
export async function setupPatchEditor(page: Page, theme: "light" | "dark") {
  await page.setViewportSize({ width: 1440, height: 900 });
  let currentFlow = structuredClone(patchFlowPayload);
  let otherFlow = structuredClone(otherFlowPayload);
  await setupWorkflowsPage(page, theme, { flows: [patchFlowPayload] });
  await page.route("**/api/flows", (route) =>
    fulfillJson(route, [currentFlow, otherFlow])
  );
  await page.route("**/api/flows/flow-2", async (route) => {
    if (route.request().method() === "PUT") {
      otherFlow = { ...otherFlow, ...route.request().postDataJSON() };
    }
    await fulfillJson(route, otherFlow);
  });
  await page.route(/\/api\/flows\/flow-2\/runs\?/, (route) =>
    fulfillJson(route, { runs: [] })
  );
  await page.route("**/api/flows/flow-1", async (route) => {
    if (route.request().method() === "PUT") {
      const payload = route.request().postDataJSON() as Partial<
        typeof currentFlow
      >;
      currentFlow = {
        ...currentFlow,
        ...payload,
        draft_graph: payload.draft_graph ?? currentFlow.draft_graph,
      };
    }
    await fulfillJson(route, currentFlow);
  });
  await page.route("**/api/integrations/slack/installations", (route) =>
    fulfillJson(route, {
      installations: [{ teamId: "T-webrenew", teamName: "webrenew" }],
    })
  );
  await page.route(
    "**/api/integrations/slack/installations/*/channels**",
    (route) =>
      fulfillJson(route, {
        channels: [{ id: "C-ops", name: "ops", isPrivate: false }],
        nextCursor: null,
      })
  );
  await page.route("**/api/flows/flow-1/versions", (route) =>
    fulfillJson(route, {
      versions: flowVersions.map(({ graph: _graph, ...summary }) => summary),
      published_version_id: "version-2",
    })
  );
  // The list carries no graphs; picking a version fetches its own.
  await page.route("**/api/flows/flow-1/versions/*", (route) => {
    const versionId = new URL(route.request().url()).pathname.split("/").pop();
    const version = flowVersions.find((entry) => entry.id === versionId);
    return version
      ? fulfillJson(route, { version })
      : fulfillJson(route, { error: "Version not found" }, 404);
  });
  return { getFlow: () => currentFlow, getOtherFlow: () => otherFlow };
}

/** Node ids of a saved graph, sorted, for comparing what reached the server. */
export function savedNodeIds(graph: { nodes: Array<{ id: string }> }) {
  return graph.nodes.map((node) => node.id).sort();
}

/** The saved x of each node on a path, in path order. */
export function savedXs(
  graph: { nodes: Array<{ id: string; position: { x: number } }> },
  path: string[]
) {
  const byId = new Map(graph.nodes.map((node) => [node.id, node.position.x]));
  return path.map((id) => byId.get(id) ?? Number.NaN);
}

/** Whether every value is greater than the one before it. */
export function strictlyIncreasing(values: number[]) {
  return values.every(
    (value, index) => index === 0 || value > (values[index - 1] ?? Infinity)
  );
}
