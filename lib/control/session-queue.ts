import {
  deliveryReadyForReview,
  deliverySnapshotSchema,
} from "@/lib/run-delivery/types";
import { deriveSessionTitle } from "./session-title";
import type {
  ControlSessionQueue,
  SessionPullRequest,
  SessionQueueStatus,
} from "./session-types";

type WorkStatus =
  | "pending"
  | "streaming"
  | "success"
  | "failed"
  | "cancelled"
  | "awaiting_input";

/** What the database knows about one session, read in a single list query. */
export type SessionQueueFacts = {
  sessionId: string;
  title: string;
  repoFullName: string | null;
  /** First request: the orchestration request or the external run prompt. */
  request: string | null;
  /** Latest direct Control turn for this session. */
  callStatus: string | null;
  callStartedAt: string | null;
  /** External (Slack/API) run this session shows, when there is one. */
  runStatus: string | null;
  runCreatedAt: string | null;
  runUpdatedAt: string | null;
  runBranch: string | null;
  runHasSandbox: boolean;
  runDelivery: unknown;
  /** Branch of the newest live worktree of the session's orchestration run. */
  worktreeBranch: string | null;
  pendingApprovals: number;
  costUsd: number | string | null;
  /** Newest successful pull request tool result of a direct Control turn. */
  pullRequestTool: string | null;
  pullRequestOutput: unknown;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function positiveInteger(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}

function deliveryPullRequest(value: unknown): SessionPullRequest | null {
  const parsed = deliverySnapshotSchema.safeParse(value);
  if (!parsed.success || !parsed.data.pullRequest) return null;
  const snapshot = parsed.data;
  const pr = snapshot.pullRequest;
  if (!pr) return null;
  return {
    number: pr.number,
    state: pr.state,
    draft: pr.draft,
    checks: snapshot.checks.state === "unknown" ? null : snapshot.checks.state,
    ready: deliveryReadyForReview(snapshot),
  };
}

const ROLLUP_CHECKS: Record<string, SessionPullRequest["checks"]> = {
  success: "success",
  failure: "failure",
  error: "failure",
  pending: "pending",
  expected: "pending",
};

/** Reads github_* pull request tool results recorded by Control turns. */
export function toolPullRequest(
  toolName: string | null,
  output: unknown
): SessionPullRequest | null {
  const result = record(output);
  if (!toolName || result?.ok !== true) return null;
  const number = positiveInteger(result.pullRequestNumber);
  if (!number) return null;
  if (toolName === "github_merge_pull_request")
    return {
      number,
      state: result.merged === true ? "merged" : "open",
      draft: false,
      checks: null,
      ready: false,
    };
  if (toolName !== "github_pull_request_status")
    return { number, state: "open", draft: false, checks: null, ready: false };
  const state =
    result.state === "merged" || result.state === "closed"
      ? result.state
      : "open";
  const draft = result.draft === true;
  const checks =
    typeof result.checkRollupState === "string"
      ? (ROLLUP_CHECKS[result.checkRollupState] ?? null)
      : null;
  const unresolved = result.unresolvedReviewThreadCount;
  const review = result.reviewDecision;
  return {
    number,
    state,
    draft,
    checks,
    ready:
      state === "open" &&
      !draft &&
      checks === "success" &&
      (unresolved === undefined || unresolved === 0) &&
      review !== "changes_requested" &&
      review !== "review_required",
  };
}

function latestWork(facts: SessionQueueFacts): {
  status: WorkStatus | null;
  startedAt: string | null;
} {
  const call = facts.callStatus
    ? {
        status: facts.callStatus,
        at: facts.callStartedAt,
        startedAt: facts.callStartedAt,
      }
    : null;
  const run = facts.runStatus
    ? {
        status: facts.runStatus,
        at: facts.runUpdatedAt,
        startedAt: facts.runCreatedAt,
      }
    : null;
  // A Control follow-up after an external run supersedes that run's state.
  const latest =
    call && run
      ? Date.parse(call.at ?? "") >= Date.parse(run.at ?? "")
        ? call
        : run
      : (call ?? run);
  return latest
    ? {
        status: latest.status as WorkStatus,
        startedAt: latest.startedAt ?? null,
      }
    : { status: null, startedAt: null };
}

function pullRequestStatus(pr: SessionPullRequest | null): SessionQueueStatus {
  if (pr?.state === "merged") return "merged";
  if (pr?.state === "open") return pr.ready ? "ready_for_review" : "pr_open";
  return "done";
}

/**
 * Resolves the session's queue state. Waiting on the operator wins, then
 * live work, then failure, then the pull request outcome.
 */
export function presentSessionQueue(
  facts: SessionQueueFacts
): ControlSessionQueue {
  const pullRequest =
    deliveryPullRequest(facts.runDelivery) ??
    toolPullRequest(facts.pullRequestTool, facts.pullRequestOutput);
  const work = latestWork(facts);
  let status: SessionQueueStatus;
  if (facts.pendingApprovals > 0 || work.status === "awaiting_input")
    status = "needs_input";
  else
    switch (work.status) {
      case "pending": {
        status = "queued";
        break;
      }
      case "streaming": {
        status = "running";
        break;
      }
      case "failed": {
        status = "failed";
        break;
      }
      default:
        status = pullRequestStatus(pullRequest);
    }
  const cost = facts.costUsd === null ? Number.NaN : Number(facts.costUsd);
  return {
    status,
    displayTitle: deriveSessionTitle({
      title: facts.title,
      request: facts.request,
    }),
    repo: facts.repoFullName,
    branch:
      facts.worktreeBranch ?? (facts.runHasSandbox ? facts.runBranch : null),
    pullRequest,
    costCents: Number.isFinite(cost) ? Math.round(cost * 100) : null,
    startedAt:
      status === "queued" || status === "running" ? work.startedAt : null,
  };
}
