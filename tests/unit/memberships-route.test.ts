import assert from "node:assert/strict";
import test, { after, mock } from "node:test";

const envNames = [
  "MOGPLEX_DATA_BACKEND",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;
const oldEnv = envNames.map((name) => process.env[name]);
process.env.MOGPLEX_DATA_BACKEND = "supabase";
process.env.SUPABASE_URL = "https://database.example";
process.env.SUPABASE_SERVICE_ROLE_KEY = "unit-test-key";
const network = mock.method(globalThis, "fetch", (async (
  input: RequestInfo | URL
) => {
  const url = new URL(String(input));
  if (url.pathname === "/rest/v1/profiles")
    return Response.json({ slug: "dana", name: "Dana", avatar_url: null });
  if (
    url.pathname === "/rest/v1/team_members" &&
    url.searchParams.has("user_id")
  )
    return Response.json([
      {
        role: "owner",
        team: { id: "t1", slug: "acme", name: "Acme", icon_path: null },
      },
      {
        role: "viewer",
        team: { id: "t2", slug: "zeta", name: "Zeta", icon_path: null },
      },
    ]);
  throw new Error(`Unexpected request ${url.pathname}`);
}) as typeof fetch);
after(() => {
  network.mock.restore();
  for (const [i, name] of envNames.entries()) {
    if (oldEnv[i] === undefined) delete process.env[name];
    else process.env[name] = oldEnv[i];
  }
});

const loadRoute = () => import("../../app/api/memberships/route");

test("GET /api/memberships adds each team's member count", async () => {
  const { createMembershipsGetHandler } = await loadRoute();
  const asked: string[][] = [];
  const handler = createMembershipsGetHandler({
    requireProfileId: async () => "user-1",
    countTeamMembers: async (ids) => {
      asked.push(ids);
      return new Map([["t1", 6]]);
    },
  });
  const body = await (await handler()).json();
  assert.deepEqual(asked, [["t1", "t2"]]);
  assert.deepEqual(
    body.teams.map((team: { slug: string; memberCount?: number }) => [
      team.slug,
      team.memberCount,
    ]),
    [
      ["acme", 6],
      // Missing from the counts: no count, so the row shows the slug alone.
      ["zeta", undefined],
    ]
  );
  assert.ok(!("memberCount" in body.teams[1]));
});

test("GET /api/memberships leaves the count out when it cannot be read", async () => {
  const { createMembershipsGetHandler } = await loadRoute();
  const handler = createMembershipsGetHandler({
    requireProfileId: async () => "user-1",
    countTeamMembers: async () => null,
  });
  const response = await handler();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.teams.length, 2);
  assert.ok(body.teams.every((team: object) => !("memberCount" in team)));
});
