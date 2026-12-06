/**
 * Control surface domain types.
 *
 * These mirror the mockup's data model and will eventually be replaced
 * by types from lib/orchestrations once missions are DB-backed.
 */

import type { RepositoryVerificationSummary } from "@/lib/agents/orchestrator/checks/receipt";

export type MissionStatus = "active" | "attention" | "completed" | "archived";

export type MissionPermissions = "Skip Permissions" | "Approve Edits";

// Order matters: index 0 is the composer default.
export const MISSION_PERMISSION_OPTIONS: MissionPermissions[] = [
  "Skip Permissions",
  "Approve Edits",
];

export type Mission = {
  id: string; // MSN-nnn
  title: string;
  ws: string; // workspace id
  status: MissionStatus;
  pinned: boolean;
  age: string;
  cost: number;
  base: string; // base branch
  env: string;
  permissions: MissionPermissions;
  approval: string;
  sandbox: string;
  archived: boolean;
  timeline: TimelineEvent[];
  targets?: string[]; // workspace ids when multi-workspace
};

export type WorktreeState =
  | "implementing"
  | "approval"
  | "failed"
  | "blocked"
  | "paused"
  | "archived";

export type Worktree = {
  id: string; // wt-x
  mission: string;
  ws: string;
  repo: string;
  agent: string;
  harness: string;
  branch: string;
  task: string;
  action: string;
  state: WorktreeState;
  elapsed: string;
  files: number;
  ahead: number;
  behind: number;
  checks: string;
  cost: number;
  ctx: number; // context %
  sandbox: string;
  risk: "low" | "medium" | "high" | "none";
  preview: string;
  warn: string;
};

export type ChangesetState =
  | "draft"
  | "queued"
  | "approved"
  | "merged"
  | "deployed"
  | "blocked";

export type Changeset = {
  id: string; // CS-nnn
  mission: string;
  worktree: string;
  ws: string;
  title: string;
  commits: number;
  range: string;
  files: number;
  add: number;
  del: number;
  review: string;
  checks: string;
  conflicts: number;
  risk: "low" | "medium" | "high";
  target: string;
  env: string;
  state: ChangesetState;
};

export type DeploymentHealth = "healthy" | "degraded" | "failed";

export type Deployment = {
  id: string; // DEP-nn
  ws: string;
  env: string;
  changeset: string;
  commit: string;
  age: string;
  health: DeploymentHealth;
  note: string;
  mission: string;
};

// Timeline event kinds
export type TimelineEventKind =
  | "user"
  | "assistant"
  | "progress"
  | "plan"
  | "delegate"
  | "tool"
  | "diff"
  | "fail"
  | "conflict"
  | "compare"
  | "approval"
  | "git"
  | "deploy"
  | "question"
  | "done"
  | "verification"
  | "env_request";

export type PlanStep = {
  n: string;
  text: string;
  state: string;
  color: string;
};

export type DiffFile = {
  path: string;
  add: string;
  del: string;
};

export type CompareColumn = {
  id: string;
  rows: Array<{ k: string; v: string }>;
};

// Base event shape
type BaseTimelineEvent = {
  id?: string;
  messageId?: string;
  kind: TimelineEventKind;
  label: string;
  time: string;
  body: string;
};

// Kind-specific payloads
export type VerificationEvent = BaseTimelineEvent & {
  kind: "verification";
  verification: RepositoryVerificationSummary;
};

export type UserEvent = BaseTimelineEvent & {
  kind: "user";
};

export type AssistantEvent = BaseTimelineEvent & {
  kind: "assistant";
  /** The model is still writing this text; the report is not clamped yet. */
  streaming?: boolean;
};

export type ProgressEvent = BaseTimelineEvent & {
  kind: "progress";
  state?: "running" | "done" | "failed";
  toolName?: string;
};

export type PlanEvent = BaseTimelineEvent & {
  kind: "plan";
  steps: PlanStep[];
  planApproved: boolean;
  /** The latest plan in a Plan mode session: shows "Approve plan and build". */
  approvable?: boolean;
};

export type DelegateEvent = BaseTimelineEvent & {
  kind: "delegate";
  chips: string[];
};

/** What a shell tool ran and printed, redacted for display. */
export type CommandEvidence = {
  command: string;
  exitCode?: number;
  stdout: string;
  stderr: string;
};

export type ToolEvent = BaseTimelineEvent & {
  kind: "tool";
  state?: "running" | "done" | "failed";
  details?: string;
  toolName?: string;
  command?: CommandEvidence;
};

export type DiffEvent = BaseTimelineEvent & {
  kind: "diff";
  files: DiffFile[];
  /** Unified patch text, rendered inline by the timeline card. */
  patch?: string;
};

export type FailEvent = BaseTimelineEvent & {
  kind: "fail";
  log: string;
  command?: CommandEvidence;
};

export type ConflictEvent = BaseTimelineEvent & {
  kind: "conflict";
};

export type CompareEvent = BaseTimelineEvent & {
  kind: "compare";
  columns: string[];
};

export type ApprovalEvent = BaseTimelineEvent & {
  kind: "approval";
  approvalText: string;
  resolved: string;
  // Tool approval fields for in-stream approvals (AI SDK v6)
  approvalId?: string;
  toolCallId?: string;
  toolName?: string;
  /** What the tool would do (its command, path or input), shown before approving. */
  inputSummary?: string;
};

export type GitEvent = BaseTimelineEvent & {
  kind: "git";
};

export type DeployEvent = BaseTimelineEvent & {
  kind: "deploy";
};

export type QuestionEvent = BaseTimelineEvent & {
  kind: "question";
};

export type DoneEvent = BaseTimelineEvent & {
  kind: "done";
};

/** Control asked the operator to fill in project environment variables. */
export type EnvRequestEvent = BaseTimelineEvent & {
  kind: "env_request";
  repoId: string;
  names: string[];
  missing: string[];
};

export type TimelineEvent =
  | VerificationEvent
  | UserEvent
  | AssistantEvent
  | ProgressEvent
  | PlanEvent
  | DelegateEvent
  | ToolEvent
  | DiffEvent
  | FailEvent
  | ConflictEvent
  | CompareEvent
  | ApprovalEvent
  | GitEvent
  | DeployEvent
  | QuestionEvent
  | DoneEvent
  | EnvRequestEvent;

// Workspace for context
export type Workspace = {
  id: string;
  name: string;
  project: string;
  provider: string;
  repo: string;
  branch: string;
  status: "active" | "paused";
};

// Full seed data shape
export type ControlSeedData = {
  missions: Mission[];
  worktrees: Worktree[];
  changesets: Changeset[];
  deployments: Deployment[];
  workspaces: Workspace[];
};
