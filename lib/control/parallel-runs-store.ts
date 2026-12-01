import type { QueryResultRow } from "pg";
import { getNeonPool } from "@/lib/db/pool";
import { lanePosition, type ParallelLanePosition } from "./parallel-runs";
import {
  RUN_CHECKS_TOOL,
  type ParallelLaneExecutionRow,
  type ParallelLaneSessionRow,
} from "./parallel-summary";
import { createSessionQueueLoader } from "./session-queue-store";
import type { ControlSessionQueue } from "./session-types";

export type ParallelQuery = <Row extends QueryResultRow>(
  sql: string,
  values: unknown[]
) => Promise<{ rows: Row[] }>;

const neonQuery: ParallelQuery = (sql, values) =>
  getNeonPool().query(sql, values);

// Archived lanes stay in the group so lane numbers never shift.
const GROUP_SESSIONS_SQL = `
SELECT id::text AS id, title, model_id, archived
FROM control_sessions
WHERE user_id = $1 AND parallel_group_id = $2
ORDER BY created_at, id`;

// The same tool-name test the Changes pane uses for file mutations.
const FILE_MUTATION_TOOLS = "write|edit|patch|apply|create_file|delete";

// Only what the summary reads: each lane's journaled file edits, and the
// check kinds and statuses of its latest run_checks receipt (no command
// output). Transcripts are never read.
const LANE_EXECUTIONS_SQL = `
WITH calls AS (
  SELECT c.id, c.conversation_id FROM ai_calls c
  WHERE c.user_id = $1 AND c.conversation_id = ANY($2::text[])
)
SELECT conversation_id, tool_call_id, tool_name, input, output FROM (
  SELECT * FROM (
    SELECT DISTINCT ON (calls.conversation_id)
      calls.conversation_id, e.tool_call_id, e.tool_name, NULL::jsonb AS input,
      jsonb_build_object(
        'verified', e.output->'verified',
        'error', e.output->'error',
        'checks', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'kind', x->'kind', 'status', x->'status', 'exitCode', x->'exitCode'))
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(e.output->'checks') = 'array'
              THEN e.output->'checks' ELSE '[]'::jsonb END) x
        ), '[]'::jsonb)
      ) AS output,
      e.finished_at
    FROM control_tool_executions e JOIN calls ON calls.id = e.ai_call_id
    WHERE e.user_id = $1 AND e.state = 'completed' AND e.tool_name = $3
    ORDER BY calls.conversation_id, e.finished_at DESC NULLS LAST
  ) latest_checks
  UNION ALL
  SELECT calls.conversation_id, e.tool_call_id, e.tool_name, e.input, e.output,
    e.finished_at
  FROM control_tool_executions e JOIN calls ON calls.id = e.ai_call_id
  WHERE e.user_id = $1 AND e.state = 'completed' AND e.tool_name <> $3
    AND e.tool_name ~* $4
) lane_work
ORDER BY finished_at NULLS FIRST, tool_call_id`;

/**
 * Everything the compare view needs for one owner's group, in three bounded
 * statements regardless of lane count: the lanes, their work-queue state
 * (shared with the session list), and their journaled edits and checks.
 */
export async function loadParallelGroupRows(input: {
  userId: string;
  groupId: string;
  query?: ParallelQuery;
}): Promise<{
  sessions: ParallelLaneSessionRow[];
  queues: Map<string, ControlSessionQueue>;
  executions: ParallelLaneExecutionRow[];
}> {
  const query = input.query ?? neonQuery;
  const { rows: sessions } = await query<ParallelLaneSessionRow>(
    GROUP_SESSIONS_SQL,
    [input.userId, input.groupId]
  );
  if (sessions.length === 0)
    return { sessions, queues: new Map(), executions: [] };
  const ids = sessions.map((session) => session.id);
  const [queues, executions] = await Promise.all([
    createSessionQueueLoader(query)(input.userId, ids),
    query<ParallelLaneExecutionRow>(LANE_EXECUTIONS_SQL, [
      input.userId,
      ids,
      RUN_CHECKS_TOOL,
      FILE_MUTATION_TOOLS,
    ]),
  ]);
  return { sessions, queues, executions: executions.rows };
}

/** Where an owned session sits in its group, for the coordinator prompt. */
export async function loadParallelLanePosition(input: {
  userId: string;
  sessionId: string;
  groupId: string;
  query?: ParallelQuery;
}): Promise<ParallelLanePosition | null> {
  const query = input.query ?? neonQuery;
  const { rows } = await query<{ id: string }>(
    `SELECT id::text AS id FROM control_sessions
     WHERE user_id = $1 AND parallel_group_id = $2 ORDER BY created_at, id`,
    [input.userId, input.groupId]
  );
  return lanePosition(
    rows.map((row) => row.id),
    input.sessionId
  );
}
