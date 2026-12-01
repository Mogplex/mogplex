import { getNeonPool } from "@/lib/db/pool";
import { presentSessionQueue, type SessionQueueFacts } from "./session-queue";
import type { ControlSessionQueue } from "./session-types";

type QueueRow = {
  session_id: string;
  title: string;
  repo_full_name: string | null;
  request: string | null;
  call_status: string | null;
  call_started_at: string | null;
  run_status: string | null;
  run_created_at: string | null;
  run_updated_at: string | null;
  run_branch: string | null;
  run_has_sandbox: boolean | null;
  run_delivery: unknown;
  worktree_branch: string | null;
  pending_approvals: number | string | null;
  cost_usd: number | string | null;
  pr_tool: string | null;
  pr_output: unknown;
};

export type SessionQueueQuery = (
  sql: string,
  values: unknown[]
) => Promise<{ rows: QueueRow[] }>;

const PULL_REQUEST_TOOLS = [
  "github_create_pull_request",
  "github_update_pull_request",
  "github_pull_request_status",
  "github_merge_pull_request",
];

// One statement for the whole page. Every lateral is bounded by an indexed
// key (conversation, run, or approval status) and returns at most one row.
const SESSION_QUEUE_SQL = `
SELECT s.id::text AS session_id,
  s.title,
  repo.full_name AS repo_full_name,
  left(coalesce(orun.request, erun.prompt), 4000) AS request,
  latest.status AS call_status,
  latest.started_at AS call_started_at,
  erun.status AS run_status,
  erun.created_at AS run_created_at,
  erun.updated_at AS run_updated_at,
  erun.working_branch AS run_branch,
  (erun.sandbox_record_id IS NOT NULL OR erun.sandbox_id IS NOT NULL) AS run_has_sandbox,
  erun.metadata->'delivery_progress' AS run_delivery,
  worktree.branch_name AS worktree_branch,
  approvals.pending AS pending_approvals,
  usage.cost_usd,
  pr.tool_name AS pr_tool,
  pr.output AS pr_output
FROM control_sessions s
LEFT JOIN repos repo ON repo.id = s.repo_id
LEFT JOIN orchestration_runs orun
  ON orun.id = s.orchestration_run_id AND orun.user_id = s.user_id
LEFT JOIN external_agent_runs erun
  ON erun.id = s.external_run_id AND erun.user_id = s.user_id
LEFT JOIN LATERAL (
  SELECT c.status, c.started_at FROM ai_calls c
  WHERE c.conversation_id = s.id::text AND c.user_id = s.user_id
  ORDER BY c.started_at DESC NULLS LAST LIMIT 1
) latest ON true
LEFT JOIN LATERAL (
  SELECT sum(cost) AS cost_usd FROM (
    SELECT c.id, c.cost_usd AS cost FROM ai_calls c
    WHERE c.conversation_id = s.id::text AND c.user_id = s.user_id
    UNION
    SELECT c.id, c.cost_usd FROM ai_calls c
    WHERE c.id = erun.ai_call_id AND c.user_id = s.user_id
  ) calls
) usage ON true
LEFT JOIN LATERAL (
  SELECT count(*) AS pending FROM control_approvals a
  JOIN ai_calls c ON c.id = a.ai_call_id
  WHERE a.user_id = s.user_id AND a.status = 'pending'
    AND (a.expires_at IS NULL OR a.expires_at > now())
    AND c.conversation_id = s.id::text
) approvals ON true
LEFT JOIN LATERAL (
  SELECT w.branch_name FROM orchestration_worktrees w
  WHERE w.run_id = s.orchestration_run_id AND w.user_id = s.user_id
    AND w.status = 'active'
  ORDER BY w.created_at DESC LIMIT 1
) worktree ON true
LEFT JOIN LATERAL (
  SELECT e.tool_name, e.output FROM control_tool_executions e
  JOIN ai_calls c ON c.id = e.ai_call_id
  WHERE c.conversation_id = s.id::text AND c.user_id = s.user_id
    AND e.state = 'completed' AND e.tool_name = ANY($3::text[])
    -- A later failed attempt (a refused merge) must not hide the real PR.
    AND e.output->>'ok' = 'true'
    AND jsonb_typeof(e.output->'pullRequestNumber') = 'number'
  ORDER BY e.finished_at DESC NULLS LAST LIMIT 1
) pr ON true
WHERE s.user_id = $1 AND s.id = ANY($2::uuid[])`;

function toFacts(row: QueueRow): SessionQueueFacts {
  return {
    sessionId: row.session_id,
    title: row.title,
    repoFullName: row.repo_full_name,
    request: row.request,
    callStatus: row.call_status,
    callStartedAt: row.call_started_at,
    runStatus: row.run_status,
    runCreatedAt: row.run_created_at,
    runUpdatedAt: row.run_updated_at,
    runBranch: row.run_branch,
    runHasSandbox: row.run_has_sandbox === true,
    runDelivery: row.run_delivery,
    worktreeBranch: row.worktree_branch,
    pendingApprovals: Number(row.pending_approvals ?? 0),
    costUsd: row.cost_usd,
    pullRequestTool: row.pr_tool,
    pullRequestOutput: row.pr_output,
  };
}

/** Reads the work-queue state of the user's listed sessions in one query. */
export function createSessionQueueLoader(
  query: SessionQueueQuery = (sql, values) =>
    getNeonPool().query<QueueRow>(sql, values)
) {
  return async function loadSessionQueues(
    userId: string,
    sessionIds: string[]
  ): Promise<Map<string, ControlSessionQueue>> {
    if (sessionIds.length === 0) return new Map();
    const { rows } = await query(SESSION_QUEUE_SQL, [
      userId,
      sessionIds,
      PULL_REQUEST_TOOLS,
    ]);
    return new Map(
      rows.map((row) => [row.session_id, presentSessionQueue(toFacts(row))])
    );
  };
}

export type LoadSessionQueues = ReturnType<typeof createSessionQueueLoader>;
