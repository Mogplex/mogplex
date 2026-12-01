/**
 * Parallel sessions: one request started as N sibling Control sessions
 * ("lanes") that share a `parallel_group_id`. Lane order is creation order.
 *
 * Pure helpers only; the compare view's data is built in ./parallel-summary.
 */

import { isUuid } from "@/lib/uuid";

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
 * coordinator uses when it delegates. The full instruction appears only on a
 * run turn while the lane has no worktree; afterwards a one-line reminder
 * names the lane's worktree, so later turns never plan a second checkout.
 */
export function buildParallelLanePromptBlock(
  position: ParallelLanePosition | null | undefined,
  context: {
    /** The session's live worktrees, as listed in the prompt. */
    worktrees: ReadonlyArray<{ id: string; branch: string; status: string }>;
    mode: "plan" | "run" | null | undefined;
  }
): string {
  if (!position || position.count < 2) return "";
  const lane = `lane ${position.index} of ${position.count}`;
  const worktree = context.worktrees.find((entry) => entry.status !== "error");
  if (worktree)
    return `
<parallel-lane>
This session is ${lane}. Work only in this lane's worktree on branch ${worktree.branch} (paths under .worktrees/${worktree.id}/); never edit the repository root checkout or another lane's worktree or branch.
</parallel-lane>
`;
  if (context.mode !== "run")
    return `
<parallel-lane>
This session is ${lane}, one of several sessions given the same request. Sibling lanes share this repository; do not edit the repository root checkout.
</parallel-lane>
`;
  return `
<parallel-lane>
This session is ${lane}. The operator started ${position.count} sessions with the same request to compare independent attempts and keep one. Sibling lanes use the same repository and may share this sandbox, so never edit files or run mutating commands in the repository root checkout.
- Before changing code, give this lane its own Git worktree: call plan_mission once with a single task that carries the operator's full request, start the sandbox if none is running, then call spawn_worktree for that task. This is the operator's explicit request for isolated work and overrides the default to edit the selected sandbox directly.
- Then do the work yourself inside that checkout: file tool paths are relative to the repository root, so prefix them with .worktrees/<worktree id>/, and run commands with the worktree's checkout path as the working directory. You may hand the task to a worker with spawn_subagent in that same worktree instead.
- Never read, change, merge, archive, or prune another lane's worktree or branch.
- Finish by reporting this lane's changed files, check results, and branch.
</parallel-lane>
`;
}

export type LaneFailure = {
  lane: number;
  stage: "create" | "start";
  /** HTTP status; null when the request never got a response. */
  status: number | null;
  error: string | null;
};

/** Why a sibling lane did not start, in words the operator can act on. */
export function describeLaneFailure(failure: LaneFailure): string {
  const what = failure.stage === "create" ? "was not created" : "did not start";
  const { status } = failure;
  let reason: string;
  if (status === null)
    reason = "the connection failed. Check your network and retry";
  else if (status === 402 || status === 429)
    reason = "a plan or rate limit was reached";
  else if (status >= 500) reason = "a server error occurred. Retry shortly";
  else reason = failure.error ?? `the request was rejected (${status})`;
  const next =
    failure.stage === "start"
      ? " Open the session to send the request again."
      : "";
  return `Lane ${failure.lane} ${what}: ${reason}.${next}`;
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
