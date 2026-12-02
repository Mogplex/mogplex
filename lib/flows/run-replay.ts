import type {
  FlowNodeRun,
  FlowRunAiCallDetail,
  FlowRunRecord,
} from "@/lib/types";
import { FAILURE_HANDLE_ID } from "./graph";
import type { FlowNodeLastRun, FlowNodeVariant } from "./node-presentation";
import { formatDuration } from "./run-presentation";
import { isRecord } from "./run-presentation-parsing";

/**
 * What replay needs from a run: the summary every run list carries, plus the
 * model calls the detail endpoint adds when it has loaded.
 */
export type ReplayRun = Pick<
  FlowRunRecord,
  "id" | "status" | "node_runs" | "created_at" | "started_at" | "completed_at"
> & { ai_calls?: FlowRunAiCallDetail[] };

/** One executed node, placed on the run's timeline (offsets from its start). */
export type RunReplayStep = {
  id: string;
  nodeId: string;
  label: string;
  nodeType: string;
  status: FlowNodeRun["status"];
  startMs: number | null;
  endMs: number | null;
  durationMs: number | null;
  error: string | null;
  exitCode: number | null;
  costUsd: number | null;
  output: Record<string, unknown> | null;
};

/** taken: the run went this way; error: it took a failure route. */
export type ReplayEdgeState = "taken" | "error" | "untaken";

export type ReplayNodeState = {
  variant: FlowNodeVariant;
  lastRun: FlowNodeLastRun | null;
  /** The exit code and first error line a failed node prints. */
  note: string | null;
};

export type RunReplayFrame = {
  cursor: number;
  /** True when unreached nodes were bypassed by a finished run. */
  bypassed: boolean;
  nodes: Map<string, ReplayNodeState>;
  edges: Map<string, ReplayEdgeState>;
  /** The last step the cursor has reached. */
  currentStep: RunReplayStep | null;
  /** The step that failed, once the cursor has reached it. */
  failedStep: RunReplayStep | null;
  elapsedMs: number;
  totalMs: number;
};

type ReplayEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
};

const EXIT_CODE_PATTERN =
  /\bexit(?:ed)?(?:\s+(?:with\s+)?(?:code|status))?\s+(\d{1,3})\b/i;

/** "harness exited 1", "exit code 137", "exit status 2" → the number. */
export function parseExitCode(error: string | null | undefined) {
  const match = error ? EXIT_CODE_PATTERN.exec(error) : null;
  return match ? Number(match[1]) : null;
}

function timeOf(value: string | null | undefined) {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function runStartTime(run: ReplayRun) {
  return timeOf(run.started_at) ?? timeOf(run.created_at);
}

function callNodeId(call: FlowRunAiCallDetail) {
  return isRecord(call.metadata) &&
    typeof call.metadata.flow_node_id === "string"
    ? call.metadata.flow_node_id
    : null;
}

/** A node's model calls; null takes every call in the run. */
function nodeCalls(run: ReplayRun, nodeId: string | null) {
  const calls = run.ai_calls ?? [];
  return nodeId === null
    ? calls
    : calls.filter((call) => callNodeId(call) === nodeId);
}

function sumOrNull(values: Array<number | null | undefined>) {
  const known = values.filter(
    (value): value is number => typeof value === "number"
  );
  return known.length > 0
    ? known.reduce((total, value) => total + value, 0)
    : null;
}

/** The run's executed nodes in the order they started. Skipped nodes are not steps. */
export function buildReplaySteps(run: ReplayRun): RunReplayStep[] {
  const origin = runStartTime(run);
  const offset = (value: string | null) => {
    const time = timeOf(value);
    return time === null || origin === null ? null : Math.max(0, time - origin);
  };
  return run.node_runs
    .filter((nodeRun) => nodeRun.status !== "skipped")
    .map((nodeRun, index) => ({ nodeRun, index }))
    .sort((a, b) => {
      const aStart = timeOf(a.nodeRun.started_at ?? a.nodeRun.created_at) ?? 0;
      const bStart = timeOf(b.nodeRun.started_at ?? b.nodeRun.created_at) ?? 0;
      return aStart - bStart || a.index - b.index;
    })
    .map(({ nodeRun }) => {
      const startMs = offset(nodeRun.started_at ?? nodeRun.created_at);
      const endMs = offset(nodeRun.completed_at);
      return {
        id: nodeRun.id,
        nodeId: nodeRun.node_id,
        label: nodeRun.node_label || nodeRun.node_id,
        nodeType: nodeRun.node_type,
        status: nodeRun.status,
        startMs,
        endMs,
        durationMs:
          nodeRun.duration_ms ??
          (startMs !== null && endMs !== null ? endMs - startMs : null),
        error: nodeRun.error,
        exitCode: parseExitCode(nodeRun.error),
        costUsd: sumOrNull(
          nodeCalls(run, nodeRun.node_id).map((call) => call.cost_usd)
        ),
        output: nodeRun.output,
      };
    });
}

function variantFor(status: FlowNodeRun["status"]): FlowNodeVariant {
  switch (status) {
    case "success":
      return "done";
    case "failed":
      return "fail";
    case "running":
    case "pending":
      return "default";
    default:
      return "skip";
  }
}

function failureNote(step: RunReplayStep) {
  const firstLine = step.error?.split("\n")[0]?.trim() || null;
  const exit = step.exitCode === null ? null : `exit ${step.exitCode}`;
  return [exit, firstLine].filter(Boolean).join(" · ") || null;
}

function stepEnd(step: RunReplayStep) {
  return step.endMs ?? (step.startMs ?? 0) + (step.durationMs ?? 0);
}

/**
 * A node the run never reached. Once a finished run is shown to its end, the
 * run bypassed it: skipped. Before that (scrubbing back, or a run still in
 * flight) it simply has not run yet. Both are drawn dimmed.
 */
export function unreachedNodeState(bypassed: boolean): ReplayNodeState {
  return {
    variant: "skip",
    lastRun: bypassed
      ? { status: "skipped", durationMs: null, costUsd: null }
      : null,
    note: null,
  };
}

/**
 * The canvas at one point of the run: the first `cursor` steps have happened.
 * An edge is taken when both of its ends ran. Node runs do not record which
 * handle a branching node chose, so when both targets of a condition ran, both
 * of its edges read as taken. `runFinished` says whether the run has ended,
 * which decides how unreached nodes read at the end.
 */
export function replayFrame(
  edges: ReplayEdge[],
  steps: RunReplayStep[],
  cursor: number,
  runFinished = true
): RunReplayFrame {
  const clamped = Math.min(Math.max(Math.round(cursor), 0), steps.length);
  const bypassed = runFinished && clamped === steps.length;
  const revealed = steps.slice(0, clamped);
  const nodes = new Map<string, ReplayNodeState>();
  for (const step of revealed) {
    nodes.set(step.nodeId, {
      variant: variantFor(step.status),
      lastRun: {
        status: step.status,
        durationMs: step.durationMs,
        costUsd: step.costUsd,
      },
      note: step.status === "failed" ? failureNote(step) : null,
    });
  }
  const ran = (nodeId: string) => nodes.has(nodeId);
  const edgeStates = new Map<string, ReplayEdgeState>();
  for (const edge of edges) {
    const taken = ran(edge.source) && ran(edge.target);
    edgeStates.set(
      edge.id,
      taken
        ? edge.sourceHandle === FAILURE_HANDLE_ID
          ? "error"
          : "taken"
        : "untaken"
    );
  }
  for (const edge of edges) {
    for (const nodeId of [edge.source, edge.target]) {
      if (!nodes.has(nodeId)) nodes.set(nodeId, unreachedNodeState(bypassed));
    }
  }
  const currentStep = revealed.at(-1) ?? null;
  return {
    cursor: clamped,
    bypassed,
    nodes,
    edges: edgeStates,
    currentStep,
    failedStep: revealed.findLast((step) => step.status === "failed") ?? null,
    // The latest end among revealed steps, so a parallel step that finished
    // before an earlier one never leaves the clock short of the run's total.
    elapsedMs: revealed.reduce(
      (latest, step) => Math.max(latest, stepEnd(step)),
      0
    ),
    totalMs: steps.reduce((latest, step) => Math.max(latest, stepEnd(step)), 0),
  };
}

export type ReplayToolCall = {
  key: string;
  name: string;
  detail: string | null;
  durationMs: number | null;
};

export type ReplayNodeUsage = {
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  sandboxRecordId: string | null;
  sandboxId: string | null;
  toolCalls: ReplayToolCall[];
};

const LAST_TOOL_CALLS = 3;

/**
 * What one node's model calls used in this run, and its last tool calls.
 * A null node reports the whole run.
 */
export function replayNodeUsage(
  run: ReplayRun,
  nodeId: string | null
): ReplayNodeUsage {
  const calls = nodeCalls(run, nodeId);
  const sandboxCall = calls.findLast(
    (call) =>
      call.sandbox_context ||
      (isRecord(call.metadata) &&
        typeof call.metadata.sandbox_record_id === "string")
  );
  const recordedSandbox =
    sandboxCall &&
    isRecord(sandboxCall.metadata) &&
    typeof sandboxCall.metadata.sandbox_record_id === "string"
      ? sandboxCall.metadata.sandbox_record_id
      : null;
  const toolCalls = calls.flatMap((call) =>
    call.tool_calls.map((toolCall, index) => ({
      key: `${call.id}:${index}`,
      name: toolCall.name,
      detail: toolCall.input_preview?.trim() || null,
      durationMs:
        typeof toolCall.duration_ms === "number" ? toolCall.duration_ms : null,
    }))
  );
  return {
    model: calls.at(-1)?.model ?? null,
    inputTokens: sumOrNull(calls.map((call) => call.input_tokens)),
    outputTokens: sumOrNull(calls.map((call) => call.output_tokens)),
    costUsd: sumOrNull(calls.map((call) => call.cost_usd)),
    sandboxRecordId:
      sandboxCall?.sandbox_context?.sandbox_record_id ?? recordedSandbox,
    sandboxId: sandboxCall?.sandbox_context?.sandbox_id ?? null,
    toolCalls: toolCalls.slice(-LAST_TOOL_CALLS),
  };
}

export type ReplayLogLine = {
  id: string;
  atMs: number | null;
  nodeId: string | null;
  tone: "info" | "ok" | "error";
  text: string;
};

const CALL_EVENT_TONE: Record<string, ReplayLogLine["tone"]> = {
  failed: "error",
  finished: "ok",
};

/**
 * One time-ordered log for the run: when each node started and how it ended,
 * with its model calls' log and tool events in between.
 */
export function buildReplayLogs(
  run: ReplayRun,
  steps: RunReplayStep[]
): ReplayLogLine[] {
  const origin = runStartTime(run);
  const lines: ReplayLogLine[] = [];
  for (const step of steps) {
    lines.push({
      id: `${step.id}:start`,
      atMs: step.startMs,
      nodeId: step.nodeId,
      tone: "info",
      text: `${step.label} started`,
    });
    if (step.status === "success" || step.status === "failed") {
      lines.push({
        id: `${step.id}:end`,
        atMs: stepEnd(step),
        nodeId: step.nodeId,
        tone: step.status === "failed" ? "error" : "ok",
        text:
          step.status === "failed"
            ? `${step.label} failed${step.error ? `: ${step.error}` : ""}`
            : `${step.label} finished in ${formatDuration(step.durationMs)}`,
      });
    }
  }
  for (const call of run.ai_calls ?? []) {
    for (const event of call.events) {
      const text =
        event.message?.trim() ||
        (event.tool_name
          ? `${event.event_type.replace("_", " ")} ${event.tool_name}`
          : null);
      if (!text) continue;
      const time = timeOf(event.created_at);
      lines.push({
        id: event.id,
        atMs:
          time === null || origin === null ? null : Math.max(0, time - origin),
        nodeId: callNodeId(call),
        tone: CALL_EVENT_TONE[event.event_type] ?? "info",
        text,
      });
    }
  }
  return lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) => (a.line.atMs ?? 0) - (b.line.atMs ?? 0) || a.index - b.index
    )
    .map(({ line }) => line);
}

/** A scrubber position: 0:48, 1:04. */
export function formatReplayClock(ms: number | null) {
  const totalSeconds = Math.max(0, Math.floor((ms ?? 0) / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

/** Token counts the way the inspector prints them: 980, 41.2k, 1.3M. */
export function formatTokenCount(count: number | null) {
  if (count === null) return null;
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)}k`;
  return `${(count / 1_000_000).toFixed(1)}M`;
}
