import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgrestShim } from "../../lib/db/postgrest-shim";
import {
  loadControlSessionPlanState,
  saveAgentSessionPlan,
  saveControlSessionPlanState,
} from "../../lib/control/session-plan-store";
import type { SessionPlan } from "../../lib/control/session-plan";

const OWNER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

let db: PGlite;
let client: NonNullable<Parameters<typeof loadControlSessionPlanState>[1]>;
let sessionId: string;

function plan(overrides: Partial<SessionPlan> = {}): SessionPlan {
  return {
    title: "Ship onboarding",
    steps: [{ id: "a", text: "Read the flow", state: "pending" }],
    editedBy: "operator",
    updatedAt: "2026-12-01T10:00:00.000Z",
    approvedAt: null,
    ...overrides,
  };
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role;"
  );
  for (const filename of [
    "20260810180000_control_sessions.sql",
    "20261201220000_control_session_plan.sql",
  ]) {
    await db.exec(
      await readFile(
        join(process.cwd(), "neon", "migrations", filename),
        "utf8"
      )
    );
  }
  client = createPostgrestShim({
    query: async (sql, values) => ({
      rows: (await db.query(sql, values ?? [])).rows as Record<
        string,
        unknown
      >[],
    }),
  }) as unknown as typeof client;
});

afterAll(async () => db.close());

beforeEach(async () => {
  await db.exec("truncate control_sessions");
  sessionId = (
    await db.query<{ id: string }>(
      "insert into control_sessions(user_id, title) values ($1, 'Plan') returning id",
      [OWNER]
    )
  ).rows[0]!.id;
});

describe("control session plan columns", () => {
  it("should read a session that never chose a mode as Build with no plan", async () => {
    expect(
      await loadControlSessionPlanState({ userId: OWNER, sessionId }, client)
    ).toEqual({ mode: "run", plan: null });
  });

  it("should reject unknown modes and non-object plans", async () => {
    await expect(
      db.query("update control_sessions set control_mode = 'build'")
    ).rejects.toThrow(/control_sessions_control_mode_valid/);
    await expect(
      db.query("update control_sessions set plan = '[]'::jsonb")
    ).rejects.toThrow(/control_sessions_plan_object/);
  });

  it("should save the mode and plan independently for the owner", async () => {
    await saveControlSessionPlanState(
      { userId: OWNER, sessionId, mode: "plan" },
      client
    );
    const saved = await saveControlSessionPlanState(
      { userId: OWNER, sessionId, plan: plan() },
      client
    );
    expect(saved).toEqual({ mode: "plan", plan: plan() });
    const { rows } = await db.query<{ control_mode: string; plan: unknown }>(
      "select control_mode, plan from control_sessions where id = $1",
      [sessionId]
    );
    expect(rows[0]).toEqual({ control_mode: "plan", plan: plan() });
  });

  it("should not read or write another user's session", async () => {
    expect(
      await loadControlSessionPlanState({ userId: OTHER, sessionId }, client)
    ).toBeNull();
    expect(
      await saveControlSessionPlanState(
        { userId: OTHER, sessionId, mode: "plan", plan: plan() },
        client
      )
    ).toBeNull();
    const { rows } = await db.query<{ control_mode: string | null }>(
      "select control_mode from control_sessions where id = $1",
      [sessionId]
    );
    expect(rows[0]?.control_mode).toBeNull();
  });

  it("should keep the operator's authorship when the agent only ticks states", async () => {
    await saveControlSessionPlanState(
      { userId: OWNER, sessionId, plan: plan() },
      client
    );
    const result = await saveAgentSessionPlan(
      {
        userId: OWNER,
        sessionId,
        title: "Ship onboarding",
        steps: [{ id: "a", text: "Read the flow", state: "done" }],
      },
      {
        load: (input) => loadControlSessionPlanState(input, client),
        save: (input) => saveControlSessionPlanState(input, client),
        now: () => "2026-12-01T11:00:00.000Z",
      }
    );
    expect(result?.change).toBe("states");
    expect(
      (await loadControlSessionPlanState({ userId: OWNER, sessionId }, client))
        ?.plan
    ).toEqual(
      plan({
        steps: [{ id: "a", text: "Read the flow", state: "done" }],
        updatedAt: "2026-12-01T11:00:00.000Z",
      })
    );
  });
});
