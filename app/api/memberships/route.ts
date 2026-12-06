import { NextResponse } from "next/server";
import { requireProfileId } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { teamIconUrlFromPath } from "@/lib/team-icons";

export type MembershipsResponse = {
  personal: {
    slug: string | null;
    name: string | null;
    avatarUrl: string | null;
  };
  teams: Array<{
    id: string;
    slug: string;
    name: string;
    iconUrl: string | null;
    role: "owner" | "admin" | "developer" | "viewer";
    /** People in the team; absent when the count could not be read. */
    memberCount?: number;
  }>;
};

/** Members per team for the given teams, or null when the read fails. */
async function countTeamMembers(
  teamIds: string[]
): Promise<Map<string, number> | null> {
  if (teamIds.length === 0) return new Map();
  const { data, error } = await supabaseAdmin
    .from("team_members")
    .select("team_id")
    .in("team_id", teamIds);
  if (error) {
    console.error("Team member counts unavailable", { error: error.message });
    return null;
  }
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as Array<{ team_id: string }>) {
    counts.set(row.team_id, (counts.get(row.team_id) ?? 0) + 1);
  }
  return counts;
}

const defaultDeps = { requireProfileId, countTeamMembers };

export function createMembershipsGetHandler(
  overrides: Partial<typeof defaultDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };
  return async function GET() {
    const profileId = await deps.requireProfileId();
    if (profileId instanceof Response) return profileId;

    const [profileResult, membersResult] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("slug, name, avatar_url")
        .eq("id", profileId)
        .single(),
      supabaseAdmin
        .from("team_members")
        .select("role, team:teams(id, slug, name, icon_path)")
        .eq("user_id", profileId),
    ]);

    if (profileResult.error) {
      return NextResponse.json(
        { error: "Failed to load profile" },
        { status: 500 }
      );
    }

    if (membersResult.error) {
      return NextResponse.json(
        { error: "Failed to load team memberships" },
        { status: 500 }
      );
    }

    const profile = profileResult.data;
    // PostgREST returns the FK join either as object (one) or array (many)
    // depending on inferred cardinality; normalize to the object form.
    type TeamJoinRow = {
      id: string;
      slug: string;
      name: string;
      icon_path: string | null;
    };
    const memberships = (membersResult.data ?? []) as unknown as Array<{
      role: "owner" | "admin" | "developer" | "viewer";
      team: TeamJoinRow | Array<TeamJoinRow> | null;
    }>;

    const teams = memberships
      .map((row) => {
        const team = Array.isArray(row.team) ? row.team[0] : row.team;
        if (!team) return null;
        return {
          id: team.id,
          slug: team.slug,
          name: team.name,
          iconUrl: teamIconUrlFromPath(team.icon_path),
          role: row.role,
        };
      })
      .filter(
        (
          row
        ): row is {
          id: string;
          slug: string;
          name: string;
          iconUrl: string | null;
          role: "owner" | "admin" | "developer" | "viewer";
        } => row !== null
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    const counts = await deps.countTeamMembers(teams.map((team) => team.id));
    const counted = counts
      ? teams.map((team) => ({
          ...team,
          memberCount: counts.get(team.id) ?? 0,
        }))
      : teams;

    const body: MembershipsResponse = {
      personal: {
        slug: (profile?.slug as string | null) ?? null,
        name: (profile?.name as string | null) ?? null,
        avatarUrl: (profile?.avatar_url as string | null) ?? null,
      },
      teams: counted,
    };

    return NextResponse.json(body);
  };
}

export const GET = createMembershipsGetHandler();
