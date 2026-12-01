import { deriveSessionTitle } from "./session-title";
import type {
  ControlSessionSummary,
  SessionPullRequest,
  SessionQueueStatus,
} from "./session-types";

export type SessionStateTone =
  | "attention"
  | "active"
  | "success"
  | "danger"
  | "neutral";

export type SessionStatePresentation = {
  status: SessionQueueStatus;
  label: string;
  tone: SessionStateTone;
};

const STATES: Record<
  SessionQueueStatus,
  Omit<SessionStatePresentation, "status">
> = {
  needs_input: { label: "Needs input", tone: "attention" },
  failed: { label: "Failed", tone: "danger" },
  running: { label: "Running", tone: "active" },
  queued: { label: "Queued", tone: "neutral" },
  ready_for_review: { label: "Ready to review", tone: "success" },
  pr_open: { label: "PR open", tone: "neutral" },
  merged: { label: "Merged", tone: "success" },
  done: { label: "Done", tone: "neutral" },
};

/**
 * The one state a row shows. A chat streaming in this tab is running even
 * before the server records it; a session waiting on the operator stays
 * "Needs input" because that is the next action. Null when unknown.
 */
export function sessionState(
  session: Pick<ControlSessionSummary, "queue">,
  working = false
): SessionStatePresentation | null {
  const stored = session.queue?.status;
  const status: SessionQueueStatus | null =
    stored === "needs_input" ? stored : working ? "running" : (stored ?? null);
  return status ? { status, ...STATES[status] } : null;
}

/** The session's display name; stored operator titles are never replaced. */
export function sessionDisplayTitle(
  session: Pick<ControlSessionSummary, "title" | "queue">
): string {
  return (
    session.queue?.displayTitle ?? deriveSessionTitle({ title: session.title })
  );
}

export type SessionFilter = "all" | "attention" | "running" | "review";

export const SESSION_FILTERS: { value: SessionFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "attention", label: "Needs attention" },
  { value: "running", label: "Running" },
  { value: "review", label: "Ready to review" },
];

const FILTER_STATUSES: Record<
  Exclude<SessionFilter, "all">,
  ReadonlySet<SessionQueueStatus>
> = {
  attention: new Set(["needs_input", "failed"]),
  running: new Set(["queued", "running"]),
  review: new Set(["ready_for_review", "pr_open"]),
};

export function matchesSessionFilter(
  state: SessionStatePresentation | null,
  filter: SessionFilter
): boolean {
  if (filter === "all") return true;
  return state !== null && FILTER_STATUSES[filter].has(state.status);
}

/** 0 for sessions that wait on the operator, so they lead every ordering. */
export function attentionRank(state: SessionStatePresentation | null) {
  return state?.status === "needs_input" ? 0 : 1;
}

/** Stable: keeps the caller's order within each attention rank. */
export function sortByAttention<T>(
  items: T[],
  stateOf: (item: T) => SessionStatePresentation | null
): T[] {
  return items
    .map((item, index) => ({ item, index, rank: attentionRank(stateOf(item)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

/** "4m", "1h 5m", "2d 3h"; under a minute is "<1m". */
export function formatElapsed(startedAt: string, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - Date.parse(startedAt)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return hours % 24
    ? `${Math.floor(hours / 24)}d ${hours % 24}h`
    : `${Math.floor(hours / 24)}d`;
}

export function formatAge(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function formatCostCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

const CHECK_MARKS = {
  success: { mark: "✓", words: "checks passed" },
  failure: { mark: "✗", words: "checks failing" },
  pending: { mark: "●", words: "checks running" },
} as const;

/** Short PR text plus the words a screen reader announces instead. */
export function pullRequestBadge(pr: SessionPullRequest) {
  const state =
    pr.state === "merged"
      ? "merged"
      : pr.state === "closed"
        ? "closed"
        : pr.draft
          ? "draft"
          : "open";
  const checks = pr.checks ? CHECK_MARKS[pr.checks] : null;
  return {
    text: checks ? `#${pr.number} ${checks.mark}` : `#${pr.number}`,
    label: `pull request #${pr.number}, ${state}${checks ? `, ${checks.words}` : ""}`,
  };
}

/** `label`, when present, replaces `text` for assistive technology. */
export type SessionMetaPart = { key: string; text: string; label?: string };

/**
 * The second row line after the state label: repository (when the list is
 * not already grouped by it), branch, pull request, cost, and elapsed time
 * for live work or the age of the last activity otherwise.
 */
export function sessionMetaParts(
  session: Pick<ControlSessionSummary, "queue" | "updated_at">,
  {
    showRepo,
    repoFallback,
    live,
    now = Date.now(),
  }: {
    showRepo: boolean;
    repoFallback: string | null;
    live: boolean;
    now?: number;
  }
): SessionMetaPart[] {
  const queue = session.queue;
  const parts: SessionMetaPart[] = [];
  const repo = queue?.repo ?? repoFallback;
  if (showRepo && repo) parts.push({ key: "repo", text: repo });
  if (queue?.branch)
    parts.push({
      key: "branch",
      text: queue.branch,
      label: `branch ${queue.branch}`,
    });
  if (queue?.pullRequest)
    parts.push({ key: "pr", ...pullRequestBadge(queue.pullRequest) });
  if (
    queue?.costCents !== null &&
    queue?.costCents !== undefined &&
    queue.costCents > 0
  ) {
    const cost = formatCostCents(queue.costCents);
    parts.push({ key: "cost", text: cost, label: `cost ${cost}` });
  }
  if (live && queue?.startedAt) {
    const elapsed = formatElapsed(queue.startedAt, now);
    parts.push({ key: "time", text: elapsed, label: `for ${elapsed}` });
  } else parts.push({ key: "time", text: formatAge(session.updated_at, now) });
  return parts;
}
