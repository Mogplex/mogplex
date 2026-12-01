import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import { createParallelGroupGetHandler } from "@/app/api/control/parallel/[groupId]/route";
import { createControlSessionsGetHandler } from "@/app/api/control/sessions/route";
import {
  loadParallelGroupRows,
  loadParallelLanePosition,
  type ParallelQuery,
} from "@/lib/control/parallel-runs-store";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const repo = "00000000-0000-4000-8000-000000000003";
const group = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";
let db: PGlite;
let client: SupabaseClient;
const query: ParallelQuery = async (sql, values) => ({
  rows: (await db.query(sql, values)).rows as never[],
});

beforeAll(async () => {
  db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: Object.fromEntries(
      Object.entries(SHIM_TYPE_PARSERS).map(([oid, parse]) => [
        Number(oid),
        parse,
      ])
    ),
  });
  expect(
    (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
  ).toBe(true);
  await db.exec(`
    insert into profiles(id) values ('${owner}'),('${other}');
    insert into workspaces(id,user_id,owner_user_id,name) values ('${repo}','${owner}','${owner}','Widgets');
    insert into repos(id,user_id,owner_user_id,workspace_id,full_name,owner,name) values ('${repo}','${owner}','${owner}','${repo}','acme/widgets','acme','widgets');
  `);
  client = createPostgrestShim({
    query: async (sql, values) => {
      const result = await db.query(sql, values ?? []);
      return { rows: result.rows as Record<string, unknown>[] };
    },
  }) as unknown as SupabaseClient;
}, 60_000);

beforeEach(async () => {
  await db.exec(
    "delete from control_tool_executions; delete from ai_calls; delete from control_sessions;"
  );
});

afterAll(async () => {
  await db.close();
});

async function insertLane(
  userId: string,
  createdAt: string,
  options: { archived?: boolean } = {}
) {
  const {
    rows: [row],
  } = await db.query<{ id: string }>(
    `insert into control_sessions
      (user_id, title, repo_id, parallel_group_id, created_at, archived, model_id)
     values ($1, 'Dark mode', $2, $3, $4, $5, 'openai/gpt-5') returning id`,
    [userId, repo, group, createdAt, options.archived ?? false]
  );
  return row.id;
}

async function insertCall(userId: string, sessionId: string, status: string) {
  const {
    rows: [row],
  } = await db.query<{ id: string }>(
    `insert into ai_calls(user_id,type,model,conversation_id,status,started_at)
     values ($1,'chat','fixture',$2,$3,now()) returning id`,
    [userId, sessionId, status]
  );
  return row.id;
}

const handler = createParallelGroupGetHandler({
  requireUserId: async () => owner,
  loadRows: (input) => loadParallelGroupRows({ ...input, query }),
});
const get = (groupId: string) =>
  handler(new Request(`https://app.test/api/control/parallel/${groupId}`), {
    params: Promise.resolve({ groupId }),
  });

it("keeps existing sessions out of every group and lists the new column", async () => {
  await db.query(
    "insert into control_sessions (user_id, title) values ($1, 'Ordinary')",
    [owner]
  );
  const list = await createControlSessionsGetHandler({
    client,
    requireUserId: async () => owner,
  })(new Request("https://app.test/api/control/sessions"));
  const [row] = await list.json();
  expect(row).toMatchObject({ title: "Ordinary", parallel_group_id: null });
  expect((await get(group)).status).toBe(404);
});

it("summarizes the owner's lanes in creation order from journaled work, never from transcripts", async () => {
  const third = await insertLane(owner, "2026-12-01T10:00:02Z");
  const first = await insertLane(owner, "2026-12-01T10:00:00Z");
  const second = await insertLane(owner, "2026-12-01T10:00:01Z", {
    archived: true,
  });
  await insertLane(other, "2026-12-01T09:00:00Z");
  // A transcript the summary must not depend on.
  await db.query(`update control_sessions set messages = $2 where id = $1`, [
    first,
    JSON.stringify([
      {
        id: "u",
        role: "user",
        parts: [{ type: "text", text: "x".repeat(5000) }],
      },
    ]),
  ]);
  const firstCall = await insertCall(owner, first, "success");
  await insertCall(owner, third, "streaming");
  const foreignCall = await insertCall(other, first, "success");
  const patch =
    "--- a/app/theme.ts\n+++ b/app/theme.ts\n@@ -1 +1,2 @@\n-light\n+dark\n+auto\n";
  const receipt = (status: string) => ({
    ok: status === "passed",
    verified: status === "passed",
    receiptVersion: 1,
    checks: ["typecheck", "lint", "build", "test"].map((kind) => ({
      kind,
      command: `pnpm ${kind}`,
      status,
      exitCode: status === "passed" ? 0 : 1,
      stdout: "a long log ".repeat(200),
    })),
  });
  await db.query(
    `insert into control_tool_executions
      (ai_call_id, tool_call_id, user_id, tool_name, input, output, state, finished_at) values
      ($1, 'edit-1', $2, 'edit_file', '{"path":"app/theme.ts"}', $3, 'completed', '2026-12-01T10:01:00Z'),
      ($1, 'checks-old', $2, 'run_checks', null, $4, 'completed', '2026-12-01T10:02:00Z'),
      ($1, 'checks-new', $2, 'run_checks', null, $5, 'completed', '2026-12-01T10:03:00Z'),
      ($1, 'edit-failed', $2, 'edit_file', '{"path":"app/broken.ts"}', null, 'failed', null),
      ($6, 'edit-foreign', $7, 'edit_file', '{"path":"secret.ts"}', $3, 'completed', '2026-12-01T10:04:00Z')`,
    [
      firstCall,
      owner,
      JSON.stringify({ ok: true, diff: patch }),
      JSON.stringify(receipt("failed")),
      JSON.stringify(receipt("passed")),
      foreignCall,
      other,
    ]
  );

  // The store reads only the latest receipt's kinds and statuses, not logs.
  const rows = await loadParallelGroupRows({
    userId: owner,
    groupId: group,
    query,
  });
  expect(rows.executions.map((row) => row.tool_call_id)).toEqual([
    "edit-1",
    "checks-new",
  ]);
  expect(JSON.stringify(rows.executions)).not.toContain("a long log");

  const response = await get(group);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(
    body.lanes.map(
      (lane: { sessionId: string; lane: number; archived: boolean }) => [
        lane.sessionId,
        lane.lane,
        lane.archived,
      ]
    )
  ).toEqual([
    [first, 1, false],
    [second, 2, true],
    [third, 3, false],
  ]);
  const [lane1, lane2, lane3] = body.lanes;
  expect(lane1.files).toEqual([
    { path: "app/theme.ts", additions: 2, deletions: 1 },
  ]);
  expect(lane1.checks).toMatchObject({
    headline: "All checks passed",
    verified: true,
  });
  expect(JSON.stringify(lane1)).not.toContain("a long log");
  expect(lane1.queue).toMatchObject({ status: "done", repo: "acme/widgets" });
  expect(lane2).toMatchObject({ files: [], checks: null });
  expect(lane3.queue).toMatchObject({ status: "running" });

  expect(
    await loadParallelLanePosition({
      userId: owner,
      sessionId: third,
      groupId: group,
      query,
    })
  ).toEqual({ index: 3, count: 3 });
  expect(
    await loadParallelLanePosition({
      userId: other,
      sessionId: third,
      groupId: group,
      query,
    })
  ).toBeNull();
});

it("never returns another user's lanes for a shared group id", async () => {
  await insertLane(other, "2026-12-01T10:00:00Z");
  expect((await get(group)).status).toBe(404);
});
