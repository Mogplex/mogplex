import { expect, test } from "@playwright/test";
import {
  resetState,
  seedState,
  user1Headers,
  user2Headers,
} from "./helpers/flows-api-fixtures";
import {
  flowVersions,
  patchDraftGraph,
} from "./helpers/flows-assistant-patch-fixtures";

test.afterEach(async ({ request }) => {
  await resetState(request);
});

test("GET /api/flows/:id/versions should list published versions newest first and serve each graph on its own, owner only", async ({
  request,
}) => {
  await seedState(request, {
    flows: [
      {
        id: "flow-1",
        user_id: "user-1",
        installation_id: 101,
        name: "Flow",
        description: null,
        notes: null,
        source_kind: "github",
        status: "active",
        draft_graph: patchDraftGraph,
        published_version_id: "version-2",
        created_at: "2026-11-24T09:00:00.000Z",
        updated_at: "2026-11-30T18:20:00.000Z",
      },
    ],
    // Seeded oldest first; the route sorts.
    flowVersions: [...flowVersions].reverse(),
  });

  const response = await request.get("/api/flows/flow-1/versions", {
    headers: user1Headers,
  });
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.published_version_id).toBe("version-2");
  expect(
    body.versions.map(
      (version: { version_number: number }) => version.version_number
    )
  ).toEqual([2, 1]);
  // The menu needs no graph; each version's graph has its own route.
  expect(body.versions[1]).not.toHaveProperty("graph");

  const one = await request.get("/api/flows/flow-1/versions/version-1", {
    headers: user1Headers,
  });
  expect(one.ok()).toBeTruthy();
  const { version } = await one.json();
  expect(version.version_number).toBe(1);
  expect(version.graph.nodes.map((node: { id: string }) => node.id)).toContain(
    "post-summary"
  );

  const missing = await request.get("/api/flows/flow-1/versions/version-9", {
    headers: user1Headers,
  });
  expect(missing.status()).toBe(404);

  for (const path of [
    "/api/flows/flow-1/versions",
    "/api/flows/flow-1/versions/version-1",
  ]) {
    const stranger = await request.get(path, { headers: user2Headers });
    expect(stranger.status()).toBe(404);
  }
});
