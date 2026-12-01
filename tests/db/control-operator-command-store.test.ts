import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { createOperatorCommandStore } from "@/lib/control/operator-command-store";
import {
  buildOperatorCommandMessage,
  buildOperatorCommandRecord,
} from "@/lib/control/operator-commands";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
let db: PGlite | undefined;

afterEach(async () => {
  await db?.close();
  db = undefined;
});

async function fixture(messages: UIMessage[], callStatus?: string) {
  db = new PGlite();
  const pg = db;
  await pg.exec(
    "create role anon; create role authenticated; create role service_role;"
  );
  for (const migration of [
    "20260810180000_control_sessions.sql",
    "20260812120000_control_sessions_repo.sql",
  ])
    await pg.exec(
      await readFile(
        new URL(`../../neon/migrations/${migration}`, import.meta.url),
        "utf8"
      )
    );
  await pg.exec(
    "create table ai_calls (id uuid primary key default gen_random_uuid(), user_id uuid, conversation_id uuid, status text, metadata jsonb, started_at timestamptz default now());"
  );
  const sessionId = (
    await pg.query<{ id: string }>(
      "insert into control_sessions(user_id, messages) values ($1, $2::jsonb) returning id",
      [owner, JSON.stringify(messages)]
    )
  ).rows[0]!.id;
  if (callStatus)
    await pg.query(
      `insert into ai_calls(user_id, conversation_id, status, metadata) values ($1, $2, $3, '{"surface":"control"}')`,
      [owner, sessionId, callStatus]
    );
  const query = async (sql: string, values: unknown[]) => ({
    rows: (await pg.query(sql, values)).rows as Array<Record<string, unknown>>,
  });
  const store = createOperatorCommandStore({
    query,
    transaction: (run) =>
      pg.transaction((tx) =>
        run(async (sql, values) => ({
          rows: (await tx.query(sql, values)).rows as Array<
            Record<string, unknown>
          >,
        }))
      ),
  });
  const stored = async () =>
    (
      await pg.query<{ messages: UIMessage[] }>(
        "select messages from control_sessions where id = $1",
        [sessionId]
      )
    ).rows[0]!.messages;
  return { store, sessionId, stored };
}

const user: UIMessage = {
  id: "u1",
  role: "user",
  parts: [{ type: "text", text: "Fix the tests" }],
};
const answer = (pending = false): UIMessage => ({
  id: "a1",
  role: "assistant",
  parts: pending
    ? [
        {
          type: "tool-git_push",
          toolCallId: "push",
          state: "approval-requested",
          input: {},
          approval: { id: "approval-1" },
        },
      ]
    : [{ type: "text", text: "Done" }],
});
const note = (stdout = "ok") =>
  buildOperatorCommandMessage(
    buildOperatorCommandRecord({
      id: "cmd-1",
      kind: "test",
      command: "CI=1 pnpm run test",
      sandboxId: "sandbox-1",
      exitCode: 0,
      durationMs: 1000,
      stdout,
      stderr: "",
      finishedAt: new Date("2026-12-01T12:00:00Z"),
    })
  );

it("appends the note after a finished turn and stores it once", async () => {
  const f = await fixture([user, answer()], "success");
  expect(await f.store.save(owner, f.sessionId, note())).toBe("saved");
  expect(await f.store.save(owner, f.sessionId, note())).toBe("exists");
  expect((await f.stored()).map((m) => m.id)).toEqual([
    "u1",
    "a1",
    "operator-command-cmd-1",
  ]);
});

it("keeps a pending approval last so it can still be answered", async () => {
  const f = await fixture([user, answer(true)], "success");
  await f.store.save(owner, f.sessionId, note());
  expect((await f.stored()).map((m) => m.id)).toEqual([
    "u1",
    "operator-command-cmd-1",
    "a1",
  ]);
});

it("places the note before a running turn's assistant message", async () => {
  const f = await fixture([user, answer()], "streaming");
  await f.store.save(owner, f.sessionId, note());
  expect((await f.stored()).map((m) => m.id)).toEqual([
    "u1",
    "operator-command-cmd-1",
    "a1",
  ]);
});

it("never writes to another user's session and redacts secrets", async () => {
  const f = await fixture([user]);
  expect(await f.store.save(other, f.sessionId, note())).toBe("not_found");
  expect(await f.store.loadSession(other, f.sessionId)).toBeNull();
  expect(await f.store.loadSession(owner, f.sessionId)).toEqual({
    id: f.sessionId,
    repoId: null,
  });
  await f.store.save(
    owner,
    f.sessionId,
    note("token ghp_abcdefghijklmnopqrstuvwxyz0123456789")
  );
  expect(JSON.stringify(await f.stored())).not.toContain(
    "ghp_abcdefghijklmnopqrstuvwxyz0123456789"
  );
});
