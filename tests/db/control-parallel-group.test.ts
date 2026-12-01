import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import { createParallelGroupGetHandler } from "@/app/api/control/parallel/[groupId]/route";
import { createControlSessionsGetHandler } from "@/app/api/control/sessions/route";
import {
  loadParallelGroupRows,
  loadParallelLanePosition,
} from "@/lib/control/parallel-runs-store";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const repo = "00000000-0000-4000-8000-0000000000aa";
const group = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";
let db: PGlite;
let client: SupabaseClient;

beforeAll(async () => {
  db = new PGlite({
    parsers: Object.fromEntries(
      Object.entries(SHIM_TYPE_PARSERS).map(([oid, parse]) => [
        Number(oid),
        parse,
      ])
    ),
  });
  await db.exec(
    `create role anon; create role authenticated; create role service_role;
    create table repos (id uuid primary key, full_name text);
    create table external_agent_runs (
      id uuid primary key, user_id uuid, repo_id uuid, sandbox_record_id uuid,
      prompt text, metadata jsonb, created_at timestamptz, updated_at timestamptz
    );`
  );
  for (const migration of [
    "20260807190000_orchestration_runs.sql",
    "20260810180000_control_sessions.sql",
    "20260810190000_control_sessions_project.sql",
    "20260812120000_control_sessions_repo.sql",
    "20260813120000_orchestration_worktrees.sql",
    "20260830120000_control_session_model.sql",
    "20260917172000_slack_control_sessions.sql",
    "20261201230000_control_sessions_parallel_group.sql",
  ])
    await db.exec(
      await readFile(
        new URL(`../../neon/migrations/${migration}`, import.meta.url),
        "utf8"
      )
    );
  await db.exec(
    `create table ai_calls (
      id uuid primary key default gen_random_uuid(), user_id uuid,
      conversation_id text, status text, input_tokens integer,
      output_tokens integer, cost_usd numeric, started_at timestamptz
    );`
  );
  client = createPostgrestShim({
    query: async (sql, values) => {
      const result = await db.query(sql, values ?? []);
      return { rows: result.rows as Record<string, unknown>[] };
    },
  }) as unknown as SupabaseClient;
}, 30_000);

beforeEach(async () => {
  await db.exec(
    "truncate control_sessions cascade; truncate ai_calls; truncate orchestration_runs cascade;"
  );
});

afterAll(async () => {
  await db.close();
});

async function insertLane(
  userId: string,
  title: string,
  createdAt: string,
  options: { archived?: boolean; runId?: string | null } = {}
) {
  const {
    rows: [row],
  } = await db.query<{ id: string }>(
    `insert into control_sessions
      (user_id, title, parallel_group_id, created_at, archived, orchestration_run_id, model_id)
     values ($1, $2, $3, $4, $5, $6, 'openai/gpt-5') returning id`,
    [
      userId,
      title,
      group,
      createdAt,
      options.archived ?? false,
      options.runId ?? null,
    ]
  );
  return row.id;
}

const handler = createParallelGroupGetHandler({
  requireUserId: async () => owner,
  loadRows: (input) => loadParallelGroupRows({ ...input, client }),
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

it("aggregates the owner's lanes in creation order, archived lanes included, in one response", async () => {
  const {
    rows: [run],
  } = await db.query<{ id: string }>(
    `insert into orchestration_runs
      (user_id, repo_id, title, slug, request, base_branch, spec_branch, integration_branch)
     values ($1, $2, 'Dark mode', 'dark-mode', 'Add dark mode', 'main', 'mogplex/spec/dark-mode', 'mogplex/integrate/dark-mode')
     returning id`,
    [owner, repo]
  );
  const third = await insertLane(owner, "Dark mode", "2026-12-01T10:00:02Z");
  const first = await insertLane(owner, "Dark mode", "2026-12-01T10:00:00Z", {
    runId: run.id,
  });
  const second = await insertLane(owner, "Dark mode", "2026-12-01T10:00:01Z", {
    archived: true,
  });
  await insertLane(other, "Someone else's lane", "2026-12-01T09:00:00Z");
  await db.query(
    `insert into ai_calls (user_id, conversation_id, status, input_tokens, output_tokens, cost_usd, started_at)
     values ($1, $2, 'success', 1000, 500, 0.12, '2026-12-01T10:01:00Z'),
            ($1, $3, 'streaming', 10, 0, 0, '2026-12-01T10:01:00Z'),
            ($4, $2, 'success', 9999, 9999, 9, '2026-12-01T10:02:00Z')`,
    [owner, first, third, other]
  );

  const response = await get(group);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(
    body.lanes.map(
      (lane: {
        sessionId: string;
        lane: number;
        archived: boolean;
        status: string;
      }) => [lane.sessionId, lane.lane, lane.archived, lane.status]
    )
  ).toEqual([
    [first, 1, false, "succeeded"],
    [second, 2, true, "not_started"],
    [third, 3, false, "running"],
  ]);
  expect(body.lanes[0].usage).toEqual({
    inputTokens: 1000,
    outputTokens: 500,
    costUsd: 0.12,
  });

  expect(
    await loadParallelLanePosition({
      userId: owner,
      sessionId: third,
      groupId: group,
      client,
    })
  ).toEqual({ index: 3, count: 3 });
  expect(
    await loadParallelLanePosition({
      userId: other,
      sessionId: third,
      groupId: group,
      client,
    })
  ).toBeNull();
});

it("never returns another user's lanes for a shared group id", async () => {
  await insertLane(other, "Theirs", "2026-12-01T10:00:00Z");
  expect((await get(group)).status).toBe(404);
});
