import type { TeamAuditQuery } from "@/lib/team-audit-store";
import { getNeonPool } from "@/lib/db/pool";

export type TeamKeyUpdater = {
  provider: string;
  updatedAt: string;
  /** Display name of who last saved the key; null when unknown. */
  updatedBy: string | null;
};

const neonQuery: TeamAuditQuery = (sql, values) =>
  getNeonPool().query(sql, values);

/**
 * Who last saved each team provider key, from the team audit log (every
 * PUT on the team keys route records `team_provider_key.updated` with the
 * provider as target). One row per provider, newest save first.
 */
export async function listTeamKeyUpdaters(
  teamId: string,
  query: TeamAuditQuery = neonQuery
): Promise<TeamKeyUpdater[]> {
  const { rows } = await query<{
    provider: string;
    updated_at: string;
    updated_by: string | null;
  }>(
    `SELECT DISTINCT ON (e.target_id)
        e.target_id AS provider,
        e.created_at AS updated_at,
        COALESCE(NULLIF(p.name, ''), NULLIF(p.username, ''), p.github_username, p.email) AS updated_by
       FROM team_audit_events e
       LEFT JOIN profiles p ON p.id = e.actor_user_id
      WHERE e.team_id = $1
        AND e.action = 'team_provider_key.updated'
        AND e.target_type = 'provider_key'
        AND e.target_id IS NOT NULL
      ORDER BY e.target_id, e.created_at DESC, e.id DESC`,
    [teamId]
  );
  return rows.map((row) => ({
    provider: row.provider,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  }));
}
