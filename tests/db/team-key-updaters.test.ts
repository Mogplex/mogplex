import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import type { TeamAuditQuery } from "@/lib/team-audit-store";
import { listTeamKeyUpdaters } from "@/lib/team-key-updaters";
import { countTeamMembers } from "@/lib/team-member-counts";

const team = "00000000-0000-4000-8000-0000000000c1";
const otherTeam = "00000000-0000-4000-8000-0000000000c2";
const dana = "00000000-0000-4000-8000-0000000000d1";
const marcus = "00000000-0000-4000-8000-0000000000d2";
const ghost = "00000000-0000-4000-8000-0000000000d3";

let db: PGlite;
let query: TeamAuditQuery;

async function event(
  teamId: string,
  actor: string | null,
  action: string,
  provider: string,
  hoursAgo: number
) {
  await db.query(
    `insert into team_audit_events
       (team_id, actor_user_id, action, target_type, target_id, created_at)
     values ($1, $2, $3, 'provider_key', $4, now() - make_interval(hours => $5::int))`,
    [teamId, actor, action, provider, hoursAgo]
  );
}

beforeAll(async () => {
  db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: SHIM_TYPE_PARSERS,
  });
  expect(
    (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
  ).toBe(true);
  query = async (sql, values) => ({
    rows: (await db.query(sql, values)).rows as never[],
  });
  await db.query(
    `insert into profiles(id, name, username, email)
     values ($1, 'Dana Okafor', 'dokafor', 'dana@acme.dev'),
            ($2, '', 'marcus', 'marcus@acme.dev'),
            ($3, null, null, 'ghost@acme.dev')`,
    [dana, marcus, ghost]
  );
  await db.query(
    `insert into teams(id, name, slug, owner_user_id)
     values ($1, 'Acme', 'acme', $3), ($2, 'Other', 'other', $3)`,
    [team, otherTeam, dana]
  );
  await event(team, dana, "team_provider_key.updated", "anthropic", 48);
  await event(team, marcus, "team_provider_key.updated", "anthropic", 2);
  await event(team, dana, "team_provider_key.deleted", "anthropic", 1);
  await event(team, ghost, "team_provider_key.updated", "openai", 5);
  await event(otherTeam, dana, "team_provider_key.updated", "ai_gateway", 1);
  // Creating a team adds its owner (Dana); add two more members to Acme.
  await db.query(
    `insert into team_members(team_id, user_id, role)
     values ($1, $2, 'developer'), ($1, $3, 'viewer')`,
    [team, marcus, ghost]
  );
}, 120_000);

afterAll(async () => {
  await db?.close();
});

describe("listTeamKeyUpdaters", () => {
  it("should return the newest save per provider with the saver's display name", async () => {
    const rows = await listTeamKeyUpdaters(team, query);
    expect(
      rows.map(({ provider, updatedBy }) => ({ provider, updatedBy }))
    ).toEqual([
      // A later delete is not a save; the empty name falls back to the username.
      { provider: "anthropic", updatedBy: "marcus" },
      // No name or username: the email.
      { provider: "openai", updatedBy: "ghost@acme.dev" },
    ]);
    expect(typeof rows[0].updatedAt).toBe("string");
  });

  it("should not read another team's events", async () => {
    expect(await listTeamKeyUpdaters(otherTeam, query)).toEqual([
      expect.objectContaining({
        provider: "ai_gateway",
        updatedBy: "Dana Okafor",
      }),
    ]);
  });
});

describe("countTeamMembers", () => {
  it("should count each team's members in one grouped row per team", async () => {
    const counts = await countTeamMembers([team, otherTeam], query);
    expect(Object.fromEntries(counts)).toEqual({ [team]: 3, [otherTeam]: 1 });
  });

  it("should leave out a team with no members and skip the query for none", async () => {
    const empty = "00000000-0000-4000-8000-0000000000c9";
    expect((await countTeamMembers([empty], query)).has(empty)).toBe(false);
    expect((await countTeamMembers([], query)).size).toBe(0);
  });
});
