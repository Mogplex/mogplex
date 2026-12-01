/**
 * Parallel sessions: one request started as N sibling Control sessions
 * ("lanes") that share a `parallel_group_id`. Lane order is creation order.
 *
 * Pure helpers only. The route in app/api/control/parallel/[groupId] loads the
 * rows and `summarizeParallelGroup` turns them into the compare view's data.
 */

import { isToolUIPart, type UIMessage } from "ai";
import {
  repositoryVerificationSummarySchema,
  type RepositoryCheckResult,
} from "@/lib/agents/orchestrator/checks/receipt";
import { isUuid } from "@/lib/uuid";
import { collectChangedFiles } from "./changed-files";

export type ParallelLanePosition = { index: number; count: number };

/** Validate an optional group id from a request body. */
export function parseParallelGroupId(
  value: unknown
): { ok: true; value: string | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value === "string" && isUuid(value))
    return { ok: true, value: value.toLowerCase() };
  return { ok: false };
}

export function laneLabel(position: ParallelLanePosition): string {
  return `Lane ${position.index} of ${position.count}`;
}

/** 1-based position of a session among its group's lanes, in lane order. */
export function lanePosition(
  laneIds: readonly string[],
  sessionId: string
): ParallelLanePosition | null {
  const index = laneIds.indexOf(sessionId);
  return index === -1 ? null : { index: index + 1, count: laneIds.length };
}

/**
 * Resize the per-lane model picks. Lane 1 always follows the composer's model
 * chip (null); added lanes default to the same model.
 */
export function resizeLaneModels(
  current: ReadonlyArray<string | null>,
  count: number
): Array<string | null> {
  const size = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
  return Array.from({ length: size }, (_, index) =>
    index === 0 ? null : (current[index] ?? null)
  );
}

/** The model each lane starts with; null picks fall back to the composer's. */
export function resolveLaneModels(
  laneModels: ReadonlyArray<string | null> | undefined,
  fallback: string | null
): Array<string | null> {
  const lanes = laneModels?.length ? laneModels : [null];
  return lanes.map((model) => model ?? fallback);
}

/**
 * Coordinator instructions for a lane. Sibling lanes run the same request in
 * the same repository and may share one sandbox, so each lane works in its own
 * worktree, created through the same plan_mission / spawn_worktree path the
 * coordinator uses when it delegates.
 */
export function buildParallelLanePromptBlock(
  position: ParallelLanePosition | null | undefined
): string {
  if (!position || position.count < 2) return "";
  return `
<parallel-lane>
This session is lane ${position.index} of ${position.count}. The operator started ${position.count} sessions with the same request to compare independent attempts and keep one. Sibling lanes use the same repository and may share this sandbox, so never edit files or run mutating commands in the repository root checkout.
- Before changing code, give this lane its own Git worktree: call plan_mission once with a single task that carries the operator's full request, start the sandbox if none is running, then call spawn_worktree for that task. This is the operator's explicit request for isolated work and overrides the default to edit the selected sandbox directly.
- Then do the work yourself inside that checkout: file tool paths are relative to the repository root, so prefix them with .worktrees/<worktree id>/, and run commands with the worktree's checkout path as the working directory. You may hand the task to a worker with spawn_subagent in that same worktree instead.
- Never read, change, merge, archive, or prune another lane's worktree or branch.
- Finish by reporting this lane's changed files, check results, and branch.
</parallel-lane>
`;
}

export type ParallelLaneStatus =
  | "running"
  | "succeeded"
  | "failed"
  | "stopped"
  | "not_started";

export type ParallelLaneCheck = {
  kind: RepositoryCheckResult["kind"];
  status: RepositoryCheckResult["status"];
};

export type ParallelLaneChecks = {
  headline: string;
  verified: boolean;
  rows: ParallelLaneCheck[];
};

export type ParallelLaneSummary = {
  sessionId: string;
  lane: number;
  title: string;
  modelId: string | null;
  archived: boolean;
  status: ParallelLaneStatus;
  files: Array<{ path: string; additions: number; deletions: number }>;
  additions: number;
  deletions: number;
  checks: ParallelLaneChecks | null;
  pullRequestUrl: string | null;
  branches: string[];
  usage: { inputTokens: number; outputTokens: number; costUsd: number } | null;
};

export type ParallelGroupSummary = {
  groupId: string;
  lanes: ParallelLaneSummary[];
};

export type ParallelLaneSessionRow = {
  id: string;
  title: string;
  model_id: string | null;
  archived: boolean;
  orchestration_run_id: string | null;
  messages: unknown;
};

export type ParallelLaneCallRow = {
  conversation_id: string | null;
  status: string;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | string | null;
  started_at: string | null;
};

export type ParallelLaneWorktreeRow = {
  run_id: string;
  branch_name: string;
  status: string;
};

function isMessageLike(value: unknown): value is UIMessage {
  if (!value || typeof value !== "object") return false;
  const record = value as { role?: unknown; parts?: unknown };
  return typeof record.role === "string" && Array.isArray(record.parts);
}

function storedMessages(value: unknown): UIMessage[] {
  return Array.isArray(value) ? value.filter(isMessageLike) : [];
}

function laneChecks(messages: UIMessage[]): ParallelLaneChecks | null {
  for (const message of [...messages].reverse()) {
    const metadata = message.metadata as
      | { repository_verification?: unknown }
      | undefined;
    if (!metadata?.repository_verification) continue;
    const parsed = repositoryVerificationSummarySchema.safeParse(
      metadata.repository_verification
    );
    if (!parsed.success) continue;
    const summary = parsed.data;
    const rows = summary.checks.map(({ kind, status }) => ({ kind, status }));
    const verified =
      summary.verified &&
      !summary.required &&
      !summary.error &&
      summary.checks.every(
        (check) => check.status === "passed" && check.exitCode === 0
      );
    return {
      headline: checksHeadline(verified, rows, summary),
      verified,
      rows,
    };
  }
  return null;
}

/** Same precedence as the timeline's verification card. */
function checksHeadline(
  verified: boolean,
  rows: ParallelLaneCheck[],
  summary: { error: string | null; required: boolean }
): string {
  if (verified) return "All checks passed";
  const failed = rows.filter((row) => row.status === "failed").length;
  if (failed > 0)
    return `${failed} ${failed === 1 ? "check" : "checks"} failed`;
  if (summary.error) return "Checks unconfirmed";
  if (rows.some((row) => row.status === "skipped"))
    return "Checks limited by request";
  return summary.required ? "Checks pending" : "Checks unavailable";
}

const PULL_REQUEST_URL = /^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/pull\/\d+$/;

function lanePullRequest(messages: UIMessage[]): string | null {
  for (const message of [...messages].reverse()) {
    if (message.role !== "assistant") continue;
    for (const part of [...message.parts].reverse()) {
      if (!isToolUIPart(part) || part.state !== "output-available") continue;
      const output = part.output as { pullRequestUrl?: unknown } | null;
      const url = output?.pullRequestUrl;
      if (typeof url === "string" && PULL_REQUEST_URL.test(url)) return url;
    }
  }
  return null;
}

function startedAt(call: ParallelLaneCallRow): number {
  return Date.parse(call.started_at ?? "") || 0;
}

function laneStatus(calls: ParallelLaneCallRow[]): ParallelLaneStatus {
  const latest = calls.reduce<ParallelLaneCallRow | null>(
    (newest, call) =>
      !newest || startedAt(call) > startedAt(newest) ? call : newest,
    null
  );
  switch (latest?.status) {
    case "pending":
    case "streaming":
      return "running";
    case "success":
      return "succeeded";
    case "failed":
      return "failed";
    case "cancelled":
      return "stopped";
    default:
      return "not_started";
  }
}

function laneUsage(calls: ParallelLaneCallRow[]) {
  if (calls.length === 0) return null;
  return calls.reduce(
    (total, call) => ({
      inputTokens: total.inputTokens + (call.input_tokens ?? 0),
      outputTokens: total.outputTokens + (call.output_tokens ?? 0),
      costUsd: total.costUsd + (Number(call.cost_usd) || 0),
    }),
    { inputTokens: 0, outputTokens: 0, costUsd: 0 }
  );
}

/**
 * Per-lane compare data from rows already scoped to one owner and group.
 * `sessions` must be in lane order.
 */
export function summarizeParallelGroup(input: {
  groupId: string;
  sessions: ParallelLaneSessionRow[];
  calls: ParallelLaneCallRow[];
  worktrees: ParallelLaneWorktreeRow[];
}): ParallelGroupSummary {
  const callsBySession = new Map<string, ParallelLaneCallRow[]>();
  for (const call of input.calls) {
    if (!call.conversation_id) continue;
    const list = callsBySession.get(call.conversation_id) ?? [];
    list.push(call);
    callsBySession.set(call.conversation_id, list);
  }
  const branchesByRun = new Map<string, string[]>();
  for (const worktree of input.worktrees) {
    if (worktree.status === "pruned") continue;
    const list = branchesByRun.get(worktree.run_id) ?? [];
    if (!list.includes(worktree.branch_name)) list.push(worktree.branch_name);
    branchesByRun.set(worktree.run_id, list);
  }
  const lanes = input.sessions.map((session, index) => {
    const messages = storedMessages(session.messages);
    const calls = callsBySession.get(session.id) ?? [];
    const files = collectChangedFiles(messages).map(
      ({ path, additions, deletions }) => ({ path, additions, deletions })
    );
    return {
      sessionId: session.id,
      lane: index + 1,
      title: session.title,
      modelId: session.model_id,
      archived: session.archived,
      status: laneStatus(calls),
      files,
      additions: files.reduce((sum, file) => sum + file.additions, 0),
      deletions: files.reduce((sum, file) => sum + file.deletions, 0),
      checks: laneChecks(messages),
      pullRequestUrl: lanePullRequest(messages),
      branches: session.orchestration_run_id
        ? (branchesByRun.get(session.orchestration_run_id) ?? [])
        : [],
      usage: laneUsage(calls),
    };
  });
  return { groupId: input.groupId, lanes };
}

export type SessionListItem<T> =
  | { kind: "session"; session: T }
  | { kind: "lanes"; groupId: string; sessions: T[] };

/**
 * Collapse sibling lanes into one list item at the position of the first
 * listed lane, keeping list order inside the group. A group with only one
 * listed lane (the others archived or filtered out) is an ordinary row.
 */
export function groupParallelLanes<
  T extends { id: string; parallel_group_id?: string | null },
>(sessions: readonly T[]): SessionListItem<T>[] {
  const items: SessionListItem<T>[] = [];
  const groups = new Map<string, T[]>();
  for (const session of sessions) {
    const groupId = session.parallel_group_id;
    if (!groupId) {
      items.push({ kind: "session", session });
      continue;
    }
    const lanes = groups.get(groupId);
    if (lanes) {
      lanes.push(session);
      continue;
    }
    const created = [session];
    groups.set(groupId, created);
    items.push({ kind: "lanes", groupId, sessions: created });
  }
  return items.map((item) =>
    item.kind === "lanes" && item.sessions.length === 1
      ? { kind: "session", session: item.sessions[0] }
      : item
  );
}
