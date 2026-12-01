import type { UIMessage } from "ai";

export type ControlSessionSummary = {
  id: string;
  title: string;
  /** Stored project label; sessions without repo_id group under "Unlinked". */
  project: string | null;
  /** Exact connected repository used for agent and sandbox context. */
  repo_id: string | null;
  /** Model selected for this conversation and its follow-up turns. */
  model_id: string | null;
  /** Server-owned orchestration run backing the mission and worktrees. */
  orchestration_run_id: string | null;
  /** An existing Slack run shown in Control without launching a second agent. */
  external_run_id?: string | null;
  /** Shared by sibling sessions started together to compare (lanes). */
  parallel_group_id?: string | null;
  pinned: boolean;
  updated_at: string;
  /** Work-queue state for the active list; absent when it could not be read. */
  queue?: ControlSessionQueue;
};

/** Where a session's work stands. */
export type SessionQueueStatus =
  | "queued"
  | "running"
  | "needs_input"
  | "ready_for_review"
  | "pr_open"
  | "merged"
  | "failed"
  | "done";

export type SessionPullRequest = {
  number: number;
  state: "open" | "closed" | "merged";
  draft: boolean;
  /** Combined check result; null when no check status was observed. */
  checks: "success" | "failure" | "pending" | null;
  /** Open, not draft, checks passed, and no outstanding review feedback. */
  ready: boolean;
};

export type ControlSessionQueue = {
  status: SessionQueueStatus;
  /** Title to show: the stored one, or a short summary of the first request. */
  displayTitle: string;
  /** Repository full name (owner/name) for linked sessions. */
  repo: string | null;
  /** Working branch, only when a sandbox or worktree holds it. */
  branch: string | null;
  pullRequest: SessionPullRequest | null;
  /** Summed recorded model cost in cents; null until any cost is recorded. */
  costCents: number | null;
  /** When the current queued or running work started. */
  startedAt: string | null;
};

export type ControlSessionRecord = ControlSessionSummary & {
  messages: UIMessage[];
};
