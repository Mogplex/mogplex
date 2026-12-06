import type { TeamAuditQuery } from "@/lib/team-audit-store";
import { getNeonPool } from "@/lib/db/pool";

const neonQuery: TeamAuditQuery = (sql, values) =>
  getNeonPool().query(sql, values);

/**
 * Members per team, counted in the database: one row per team however large
 * the team is. A team with no members is absent from the map.
 */
export async function countTeamMembers(
  teamIds: string[],
  query: TeamAuditQuery = neonQuery
): Promise<Map<string, number>> {
  if (teamIds.length === 0) return new Map();
  const { rows } = await query<{ team_id: string; members: number }>(
    `SELECT team_id, count(*)::int AS members
       FROM team_members
      WHERE team_id = ANY($1::uuid[])
      GROUP BY team_id`,
    [teamIds]
  );
  return new Map(rows.map((row) => [row.team_id, Number(row.members)]));
}
