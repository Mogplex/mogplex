import type { QueryResultRow } from "pg";
import { getNeonPool } from "@/lib/db/pool";
import type { TeamAuditPayload } from "@/lib/team-audit";
import type {
  TeamAuditCategory,
  TeamAuditCounts,
  TeamAuditFilters,
} from "@/lib/team-audit-filters";

export type TeamAuditQuery = <Row extends QueryResultRow>(
  sql: string,
  values: unknown[]
) => Promise<{ rows: Row[] }>;

export type TeamAuditRow = {
  id: string;
  action: string;
  decision_code: string | null;
  target_type: string;
  target_id: string | null;
  actor_user_id: string | null;
  repo_id: string | null;
  sandbox_record_id: string | null;
  ai_call_id: string | null;
  job_run_id: string | null;
  request_id: string | null;
  auth_source: string | null;
  payload: TeamAuditPayload;
  created_at: string;
};

export type TeamAuditCursor = { createdAt: string; id: string };

const neonQuery: TeamAuditQuery = (sql, values) =>
  getNeonPool().query(sql, values);

/**
 * Category predicates over the recorded action names. A denied event is any
 * event carrying the rule that stopped it; the other categories exclude
 * denied events so the chip counts never overlap.
 */
const CATEGORY_SQL: Record<TeamAuditCategory, string> = {
  denied: "decision_code IS NOT NULL",
  members: `decision_code IS NULL AND (action LIKE 'member.%' OR action LIKE 'invite.%'
    OR action IN ('team.owner_transferred', 'team.signup_domain.changed'))`,
  keys: `decision_code IS NULL AND (action LIKE 'team_provider_key.%'
    OR action LIKE 'model_allowlist.%' OR action LIKE 'model.%'
    OR action LIKE 'api_key_access.%' OR action LIKE 'decision_checks.%')`,
  github: `decision_code IS NULL AND (action LIKE 'github.%'
    OR action LIKE 'team.installation.%')`,
};

const COLUMNS = `id::text AS id, action, decision_code, target_type, target_id,
  actor_user_id::text AS actor_user_id, repo_id::text AS repo_id,
  sandbox_record_id::text AS sandbox_record_id, ai_call_id::text AS ai_call_id,
  job_run_id::text AS job_run_id, request_id, auth_source, payload, created_at`;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

/**
 * WHERE clause for a team plus every filter except the category, which
 * callers add (the list) or fan out over (the counts). Values are positional
 * from $1.
 */
function baseWhere(teamId: string, filters: TeamAuditFilters) {
  const values: unknown[] = [teamId];
  const clauses = ["team_id = $1"];
  if (filters.query) {
    values.push(`%${escapeLike(filters.query)}%`);
    const n = `$${values.length}`;
    clauses.push(
      `(action ILIKE ${n} OR target_type ILIKE ${n} OR coalesce(target_id, '') ILIKE ${n})`
    );
  }
  if (filters.actorUserId) {
    values.push(filters.actorUserId);
    clauses.push(`actor_user_id = $${values.length}::uuid`);
  }
  if (filters.sinceDays) {
    values.push(filters.sinceDays);
    clauses.push(
      `created_at >= now() - make_interval(days => $${values.length}::int)`
    );
  }
  return { clauses, values };
}

/** One page of events, newest first, after the keyset cursor. */
export async function listTeamAuditEvents(
  teamId: string,
  filters: TeamAuditFilters,
  cursor: TeamAuditCursor | null,
  limit: number,
  query: TeamAuditQuery = neonQuery
): Promise<TeamAuditRow[]> {
  const { clauses, values } = baseWhere(teamId, filters);
  if (filters.category) clauses.push(`(${CATEGORY_SQL[filters.category]})`);
  if (cursor) {
    values.push(cursor.createdAt, cursor.id);
    const at = `$${values.length - 1}::timestamptz`;
    const id = `$${values.length}::uuid`;
    clauses.push(`(created_at < ${at} OR (created_at = ${at} AND id < ${id}))`);
  }
  values.push(limit);
  const { rows } = await query<TeamAuditRow>(
    `SELECT ${COLUMNS} FROM team_audit_events
     WHERE ${clauses.join(" AND ")}
     ORDER BY created_at DESC, id DESC
     LIMIT $${values.length}::int`,
    values
  );
  return rows;
}

/** Event counts per chip under the search, actor and time filters. */
export async function countTeamAuditEvents(
  teamId: string,
  filters: TeamAuditFilters,
  query: TeamAuditQuery = neonQuery
): Promise<TeamAuditCounts> {
  const { clauses, values } = baseWhere(teamId, filters);
  const { rows } = await query<Record<keyof TeamAuditCounts, number>>(
    `SELECT count(*)::int AS "all",
       count(*) FILTER (WHERE ${CATEGORY_SQL.denied})::int AS denied,
       count(*) FILTER (WHERE ${CATEGORY_SQL.members})::int AS members,
       count(*) FILTER (WHERE ${CATEGORY_SQL.keys})::int AS keys,
       count(*) FILTER (WHERE ${CATEGORY_SQL.github})::int AS github
     FROM team_audit_events WHERE ${clauses.join(" AND ")}`,
    values
  );
  const row = rows[0];
  return {
    all: Number(row?.all ?? 0),
    denied: Number(row?.denied ?? 0),
    members: Number(row?.members ?? 0),
    keys: Number(row?.keys ?? 0),
    github: Number(row?.github ?? 0),
  };
}
