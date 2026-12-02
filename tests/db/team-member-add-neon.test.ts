import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAddTeamMemberHandler } from "@/app/api/teams/[teamId]/members/add/route";
import { createPostgrestShim, type Queryable } from "@/lib/db/postgrest-shim";

const owner = "00000000-0000-4000-8000-000000000001";
const teammate = "00000000-0000-4000-8000-000000000002";
const team = "00000000-0000-4000-8000-000000000003";
const migration = new URL(
  "../../neon/migrations/20261021170000_team_domain_join.sql",
  import.meta.url
);

// MOGPLEX-1Y: on the Neon backend the route's `.rpc(...).maybeSingle()` threw
// "maybeSingle is not a function". Drive the real route through the real shim.
describe("POST /api/teams/[teamId]/members/add on the Neon shim", () => {
  let pglite: PGlite;
  let handler: ReturnType<typeof createAddTeamMemberHandler>;

  beforeEach(async () => {
    pglite = new PGlite();
    await pglite.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public."user" (id uuid primary key, email text, "emailVerified" boolean);
      create table public.profiles (id uuid primary key, auth_user_id uuid references public."user"(id), email text);
      create table public.teams (id uuid primary key, name text);
      create table public.team_members (team_id uuid references public.teams(id) on delete cascade,
        user_id uuid references public.profiles(id) on delete cascade, role text,
        invited_by_user_id uuid, id uuid not null default gen_random_uuid(),
        primary key (team_id, user_id));
      create table public.team_audit_events (team_id uuid, actor_user_id uuid, actor_member_id uuid, action text, target_type text, target_id text, payload jsonb);
      create table public.session (id text primary key, "userId" uuid references public."user"(id));
      insert into public."user" values ('${owner}', 'owner@example.com', true),
        ('${teammate}', 'person@example.com', true);
      insert into public.profiles values ('${owner}', '${owner}', 'owner@example.com'),
        ('${teammate}', '${teammate}', 'person@example.com');
      insert into public.teams values ('${team}', 'Example');
      insert into public.team_members(team_id,user_id,role) values ('${team}', '${owner}', 'owner');
    `);
    await pglite.exec(await readFile(migration, "utf8"));
    const queryable: Queryable = {
      query: async (text, values) => ({
        rows: (await pglite.query(text, values ?? [])).rows as Record<
          string,
          unknown
        >[],
      }),
    };
    handler = createAddTeamMemberHandler({
      // Same cast as lib/supabase/admin.ts uses for the Neon backend.
      db: createPostgrestShim(queryable) as unknown as SupabaseClient,
      requireProfileId: async () => owner,
      loadTeamMembershipAuth: async () => ({
        ok: true as const,
        role: "owner" as const,
        canManage: true,
      }),
    });
  });

  afterEach(async () => {
    await pglite.close();
  });

  const post = (body: unknown) =>
    handler(
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ teamId: team }) }
    );

  it("should add a verified member when the data backend is the Neon shim", async () => {
    const response = await post({
      email: "person@example.com",
      role: "developer",
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      member: { userId: teammate, role: "developer" },
    });
    const { rows } = await pglite.query<{ role: string }>(
      "select role from public.team_members where user_id = $1",
      [teammate]
    );
    expect(rows).toEqual([{ role: "developer" }]);
  });

  it("should map the function's refusal to 404 when the account is missing", async () => {
    const response = await post({
      email: "nobody@example.com",
      role: "developer",
    });

    expect(response.status).toBe(404);
  });
});
