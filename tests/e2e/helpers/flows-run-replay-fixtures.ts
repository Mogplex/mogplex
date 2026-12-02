import type { Page } from "@playwright/test";
import type {
  AiCallEvent,
  FlowRunAiCallDetail,
  FlowRunDetail,
  FlowRunRecord,
} from "../../../lib/types";
import { buildFlowRun } from "./flows-canvas-fixtures";
import { fulfillJson } from "./flows-pane-keyboard-fixtures";

// Runs over the keyboard fixtures' graph: start -> Reviewer A -> Reviewer B -> end.
const START = "2026-12-01T20:09:00.000Z";

function at(seconds: number) {
  return new Date(Date.parse(START) + seconds * 1000).toISOString();
}

function callEvent(
  id: string,
  seconds: number,
  eventType: AiCallEvent["event_type"],
  message: string
): AiCallEvent {
  return {
    id,
    ai_call_id: "call-b",
    user_id: "user-1",
    conversation_id: null,
    repo_id: "repo-1",
    event_type: eventType,
    tool_name: null,
    message,
    payload: {},
    created_at: at(seconds),
  };
}

function reviewerBCall(): FlowRunAiCallDetail {
  return {
    id: "call-b",
    user_id: "user-1",
    type: "agent",
    model: "anthropic/claude-sonnet-5-5",
    input_tokens: 41_200,
    output_tokens: 6_800,
    cache_read_input_tokens: null,
    cache_creation_input_tokens: null,
    reasoning_tokens: null,
    gateway_generation_id: null,
    cost_source: "gateway",
    total_tokens: 48_000,
    cost_usd: 0.11,
    duration_ms: 46_000,
    started_at: at(2),
    completed_at: at(48),
    status: "failed",
    error: "harness exited 1",
    conversation_id: null,
    job_run_id: "job-failed",
    repo_id: "repo-1",
    limit_claim_id: null,
    cancel_requested_at: null,
    control_state: "active",
    runtime_command_id: null,
    tool_calls_count: 3,
    tool_calls: [
      {
        name: "read_file",
        input_preview: "lib/previews/pages.ts",
        duration_ms: 100,
      },
      {
        name: "edit_file",
        input_preview: "app/preview/[slug]/page.tsx",
        duration_ms: 300,
      },
      { name: "run_command", input_preview: "pnpm build", duration_ms: 31_000 },
    ],
    metadata: {
      flow_node_id: "agent-b",
      sandbox_record_id: "sbx-rec-1",
    },
    sandbox_context: {
      sandbox_record_id: "sbx-rec-1",
      sandbox_id: "sbx_9k2f",
      compute_billing_source: "platform",
      billing_project_id: null,
      billing_team_id: null,
      preview_url: null,
    },
    events: [
      callEvent("ev-1", 12, "log", "pnpm build"),
      callEvent(
        "ev-2",
        47,
        "log",
        "ERR TypeError: Cannot read properties of undefined (reading 'slug')"
      ),
      callEvent("ev-3", 48, "failed", "Command failed with exit code 1."),
    ],
  } as FlowRunAiCallDetail;
}

/** A run that failed in Reviewer B, which has no error route. */
export function buildFailedRunDetail(): FlowRunDetail {
  const summary = buildFlowRun({
    id: "job-failed",
    status: "failed",
    created_at: START,
    started_at: START,
    completed_at: at(48),
    duration_ms: 48_000,
    cost_usd: 0.11,
    input_tokens: 41_200,
    output_tokens: 6_800,
    error: "harness exited 1",
    requeueable: true,
    metadata: {
      repo_id: "repo-1",
      repo_full_name: "webrenew/blackbox",
      working_branch: "automation/preview-7f3a",
      sandbox_record_id: "sbx-rec-1",
    },
    nodeRuns: [
      {
        node_id: "start",
        node_type: "start",
        node_label: "PR opened",
        status: "success",
        started_at: at(0),
        completed_at: at(0.2),
        duration_ms: 200,
      },
      {
        node_id: "agent-a",
        node_label: "Reviewer A",
        status: "success",
        started_at: at(0.2),
        completed_at: at(2),
        duration_ms: 1_800,
        output: { summary: "Looks fine." },
      },
      {
        node_id: "agent-b",
        node_label: "Reviewer B",
        status: "failed",
        started_at: at(2),
        completed_at: at(48),
        duration_ms: 46_000,
        error: "harness exited 1",
      },
      {
        node_id: "end",
        node_type: "end",
        node_label: "Done",
        status: "skipped",
      },
    ],
  });
  return {
    ...summary,
    dispatch_events: [],
    ai_calls: [reviewerBCall()],
    review_findings: [],
    waits: [],
  };
}

/** A run that went all the way through. */
export function buildSucceededRunDetail(): FlowRunDetail {
  const summary = buildFlowRun({
    id: "job-ok",
    status: "success",
    created_at: "2026-12-01T19:42:00.000Z",
    started_at: "2026-12-01T19:42:00.000Z",
    completed_at: "2026-12-01T19:43:04.000Z",
    duration_ms: 64_000,
    cost_usd: 0.18,
    nodeRuns: (
      [
        ["start", "start", "PR opened", 0, 1],
        ["agent-a", "agent", "Reviewer A", 1, 30],
        ["agent-b", "agent", "Reviewer B", 30, 63],
        ["end", "end", "Done", 63, 64],
      ] as const
    ).map(([nodeId, nodeType, label, from, to]) => ({
      node_id: nodeId,
      node_type: nodeType,
      node_label: label,
      status: "success" as const,
      started_at: new Date(
        Date.parse("2026-12-01T19:42:00.000Z") + from * 1000
      ).toISOString(),
      completed_at: new Date(
        Date.parse("2026-12-01T19:42:00.000Z") + to * 1000
      ).toISOString(),
      duration_ms: (to - from) * 1000,
    })),
  });
  return {
    ...summary,
    dispatch_events: [],
    ai_calls: [],
    review_findings: [],
    waits: [],
  };
}

/** Serve the run list and each run's detail for flow-1. */
export async function stubReplayRuns(page: Page, details: FlowRunDetail[]) {
  const summaries: FlowRunRecord[] = details.map(
    ({
      dispatch_events: _d,
      ai_calls: _a,
      review_findings: _r,
      waits: _w,
      ...summary
    }) => summary
  );
  await page.route(/\/api\/flows\/flow-1\/runs\?/, (route) =>
    fulfillJson(route, { runs: summaries })
  );
  for (const detail of details) {
    await page.route(`**/api/flows/flow-1/runs/${detail.id}`, (route) =>
      fulfillJson(route, { run: detail })
    );
  }
}
