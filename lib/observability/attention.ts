import type { PendingApproval } from "@/lib/flows/approvals-client";
import { formatCount } from "@/lib/observability/observe-format";

/**
 * How long an approval has left, as the board prints it: "expires in 48m",
 * "expires in 30s", "expiring" once the deadline has passed, or null when
 * the request never expires.
 */
export function approvalExpiry(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return null;
  const remainingMs = Date.parse(expiresAt) - now;
  if (Number.isNaN(remainingMs)) return null;
  if (remainingMs <= 0) return "expiring";
  const minutes = Math.floor(remainingMs / 60_000);
  if (minutes >= 60)
    return `expires in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  if (minutes > 0) return `expires in ${minutes}m`;
  return `expires in ${Math.floor(remainingMs / 1_000)}s`;
}

/** "12m ago", measured from `now` so a card and its tests agree. */
function requestedAgo(createdAt: string, now: number) {
  const minutes = Math.floor((now - Date.parse(createdAt)) / 60_000);
  if (Number.isNaN(minutes)) return "requested";
  if (minutes < 1) return "requested just now";
  if (minutes < 60) return `requested ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `requested ${hours}h ago`
    : `requested ${Math.floor(hours / 24)}d ago`;
}

/**
 * An approval card's three lines: the mono chip (tool name, or "Manual
 * approval"), the title (node and agent, or the gate's prompt) and the
 * meta line (repository, age and deadline).
 */
export function presentApproval(approval: PendingApproval, now = Date.now()) {
  const config = approval.wait_config;
  const expiry = approvalExpiry(approval.expires_at, now);
  if (config.kind === "tool_approval") {
    const title = `${config.nodeLabel ?? "Agent"}${config.agentName ? ` · ${config.agentName}` : ""}`;
    const meta = [
      config.repoFullName,
      requestedAgo(approval.created_at, now),
      expiry,
    ]
      .filter(Boolean)
      .join(" · ");
    return { chip: config.toolName, title, meta, toolInput: config.toolInput };
  }
  const meta = [requestedAgo(approval.created_at, now), expiry]
    .filter(Boolean)
    .join(" · ");
  return {
    chip: "Manual approval",
    title: config.prompt,
    meta,
    toolInput: null,
  };
}

type QueueState = {
  settled: boolean;
  failed: boolean;
  total: number;
  more?: boolean;
};

/**
 * "3 open": approvals, agent requests and runs waiting to start, together.
 * Unknown (undefined) until every queue has settled, and while any queue has
 * failed, so the number is either complete or absent. `more` carries a
 * capped approvals page through, for a "50+" style label.
 */
export function attentionOpenCount(queues: QueueState[]) {
  if (queues.some((queue) => !queue.settled || queue.failed)) return undefined;
  let total = 0;
  let more = false;
  for (const queue of queues) {
    total += queue.total;
    more ||= queue.more === true;
  }
  return { total, more };
}

/**
 * One queue's count, only while it loaded cleanly. SWR keeps the last data
 * through a failed refetch; that stale number must not show beside an error.
 */
export function queueCount<T>(
  queue: { data?: T; error?: unknown },
  read: (data: T) => { total: number; more: boolean }
) {
  if (queue.error !== undefined || queue.data === undefined) return undefined;
  return read(queue.data);
}

/** A count with a trailing "+" when the queue holds more than it returned. */
export function formatQueueCount(count: { total: number; more: boolean }) {
  return `${formatCount(count.total)}${count.more ? "+" : ""}`;
}
