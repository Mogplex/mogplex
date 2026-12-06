import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import {
  NO_TEAM_AUDIT_FILTERS,
  type TeamAuditFilters,
} from "@/lib/team-audit-filters";
import {
  countTeamAuditEvents,
  listTeamAuditEvents,
  type TeamAuditQuery,
} from "@/lib/team-audit-store";

const team = "00000000-0000-4000-8000-0000000000a1";
const otherTeam = "00000000-0000-4000-8000-0000000000a2";
const dana = "00000000-0000-4000-8000-0000000000b1";
const marcus = "00000000-0000-4000-8000-0000000000b2";

let db: PGlite;
let query: TeamAuditQuery;

const filters = (patch: Partial<TeamAuditFilters>): TeamAuditFilters => ({
  ...NO_TEAM_AUDIT_FILTERS,
  ...patch,
});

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
  await db.query("insert into profiles(id) values ($1), ($2)", [dana, marcus]);
  await db.query(
    `insert into teams(id, name, slug, owner_user_id)
     values ($1, 'Acme', 'acme', $3), ($2, 'Other', 'other', $3)`,
    [team, otherTeam, dana]
  );
  // [team, actor, action, decision, target type, target id, days ago]
  const events: Array<
    [string, string, string, string | null, string, string, number]
  > = [
    [team, dana, "member.role_changed", null, "member", marcus, 0],
    [team, dana, "invite.created", null, "invite", "jordan@acme.dev", 1],
    [
      team,
      marcus,
      "model.denied",
      "model_not_in_allowlist",
      "model",
      "openai/gpt-oss-120b",
      2,
    ],
    [team, dana, "model_allowlist.changed", null, "team", "acme", 3],
    [
      team,
      dana,
      "team_provider_key.updated",
      null,
      "provider_key",
      "openai",
      10,
    ],
    [team, marcus, "github.pull_request.merge", null, "repo", "acme/web", 12],
    [team, dana, "team.installation.attached", null, "installation", "12", 40],
    [team, dana, "team.icon.updated", null, "team", "acme", 0],
    [otherTeam, dana, "member.role_changed", null, "member", marcus, 0],
  ];
  for (const [
    teamId,
    actor,
    action,
    decision,
    targetType,
    targetId,
    daysAgo,
  ] of events) {
    await db.query(
      `insert into team_audit_events
         (team_id, actor_user_id, action, decision_code, target_type, target_id, created_at)
       values ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7::int))`,
      [teamId, actor, action, decision, targetType, targetId, daysAgo]
    );
  }
}, 120_000);

afterAll(async () => {
  await db.close();
});

describe("team audit store", () => {
  it("counts every category for one team without overlap", async () => {
    expect(
      await countTeamAuditEvents(team, NO_TEAM_AUDIT_FILTERS, query)
    ).toEqual({ all: 8, denied: 1, members: 2, keys: 2, github: 2 });
  });

  it("narrows the list to a category, newest first", async () => {
    const rows = await listTeamAuditEvents(
      team,
      filters({ category: "members" }),
      null,
      25,
      query
    );
    expect(rows.map((row) => row.action)).toEqual([
      "member.role_changed",
      "invite.created",
    ]);
    const denied = await listTeamAuditEvents(
      team,
      filters({ category: "denied" }),
      null,
      25,
      query
    );
    expect(denied.map((row) => row.decision_code)).toEqual([
      "model_not_in_allowlist",
    ]);
  });

  it("applies search, actor and time window to both the list and the counts", async () => {
    const search = filters({ query: "ACME/" });
    expect(
      (await listTeamAuditEvents(team, search, null, 25, query)).map(
        (row) => row.target_id
      )
    ).toEqual(["acme/web"]);

    const byMarcus = filters({ actorUserId: marcus });
    expect(await countTeamAuditEvents(team, byMarcus, query)).toEqual({
      all: 2,
      denied: 1,
      members: 0,
      keys: 0,
      github: 1,
    });

    const lastWeek = filters({ sinceDays: 7 });
    expect((await countTeamAuditEvents(team, lastWeek, query)).all).toBe(5);
  });

  it("treats LIKE wildcards in the search as literal text", async () => {
    const rows = await listTeamAuditEvents(
      team,
      filters({ query: "%" }),
      null,
      25,
      query
    );
    expect(rows).toEqual([]);
  });

  it("pages with the keyset cursor under a filter", async () => {
    const first = await listTeamAuditEvents(
      team,
      filters({ category: "keys" }),
      null,
      1,
      query
    );
    expect(first.map((row) => row.action)).toEqual(["model_allowlist.changed"]);
    const next = await listTeamAuditEvents(
      team,
      filters({ category: "keys" }),
      { createdAt: first[0]!.created_at, id: first[0]!.id },
      25,
      query
    );
    expect(next.map((row) => row.action)).toEqual([
      "team_provider_key.updated",
    ]);
  });
});
