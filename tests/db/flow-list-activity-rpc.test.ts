import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeEntityDispatchEvents } from "@/lib/automation-dispatch";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import { listOwnedFlowsWithSummaries } from "@/lib/flows/api-flow-list";
import {
  parseFlowRunActivityRow,
  summarizeFlowRunActivity,
} from "@/lib/flows/run-activity";
import { summarizeEntityJobRuns } from "@/lib/job-runs";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createFlowActivityDb } from "./helpers/flow-activity-fixture";

const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();
const RUN_SELECT =
  "id, flow_id, status, error, started_at, created_at, last_start_attempt_at, cost_usd, duration_ms";

type AutomationDb = Awaited<ReturnType<typeof createFlowActivityDb>>;

async function insertFlow(db: AutomationDb, name: string) {
  const { rows } = await db.pg.query<{ id: string }>(
    "insert into flows(user_id,installation_id,name,status) values('owner',123,$1,'inactive') returning id",
    [name]
  );
  return rows[0].id;
}

type SeedRun = {
  status: string;
  started?: number | null;
  created: number;
  cost?: number | null;
  duration?: number | null;
  error?: string;
};

async function insertRuns(db: AutomationDb, flowId: string, runs: SeedRun[]) {
  for (const run of runs) {
    await db.pg.query(
      `insert into job_runs(flow_id,status,started_at,created_at,cost_usd,duration_ms,error)
       values($1,$2,$3,$4,$5,$6,$7)`,
      [
        flowId,
        run.status,
        run.started === undefined || run.started === null
          ? null
          : at(run.started),
        at(run.created),
        run.cost ?? null,
        run.duration ?? null,
        run.error ?? null,
      ]
    );
  }
}

/** What the list showed when it summarized every job run row of the flow. */
async function rowPathSummary(flowId: string) {
  const { data: runs, error } = await supabaseAdmin
    .from("job_runs")
    .select(RUN_SELECT)
    .eq("flow_id", flowId);
  if (error) throw error;
  const { data: events, error: eventError } = await supabaseAdmin
    .from("automation_dispatch_events")
    .select("id, job_run_id, trigger_id, flow_id, outcome, reason, created_at")
    .eq("flow_id", flowId);
  if (eventError) throw eventError;
  return {
    ...summarizeEntityJobRuns(runs ?? [], NOW),
    ...summarizeEntityDispatchEvents(events ?? [], NOW),
    ...summarizeFlowRunActivity(runs ?? [], NOW),
  };
}

function roundCosts<T extends Record<string, unknown>>(summary: T) {
  const round = (value: unknown) =>
    typeof value === "number" ? Math.round(value * 1e8) / 1e8 : value;
  return {
    ...summary,
    cost_7d_usd: round(summary.cost_7d_usd),
    avg_cost_per_run_usd: round(summary.avg_cost_per_run_usd),
    avg_duration_ms: round(summary.avg_duration_ms),
  };
}

const SUMMARY_KEYS = [
  "last_job_run_id",
  "last_run_status",
  "last_run_started_at",
  "last_run_error",
  "running_count",
  "pending_count",
  "failed_24h",
  "last_run_repairable",
  "last_run_requeueable",
  "last_run_cancelable",
  "suppressed_24h",
  "deferred_24h",
  "start_failed_24h",
  "last_pressure_reason",
  "last_pressure_at",
  "runs_7d",
  "cost_7d_usd",
  "avg_cost_per_run_usd",
  "avg_duration_ms",
] as const;

function pickSummary(summary: Record<string, unknown> | undefined) {
  return roundCosts(
    Object.fromEntries(SUMMARY_KEYS.map((key) => [key, summary?.[key]]))
  );
}

describe("flow_list_activity", () => {
  let db: AutomationDb;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    db = await createFlowActivityDb();
  });

  afterEach(async () => {
    vi.useRealTimers();
    await db?.close();
  });

  it("should match the row-by-row summary at every window edge", async () => {
    const busy = await insertFlow(db, "Busy");
    const requeued = await insertFlow(db, "Requeued");
    const idle = await insertFlow(db, "Idle");
    const retried = await insertFlow(db, "Retried");
    const dormant = await insertFlow(db, "Dormant");
    await insertRuns(db, busy, [
      {
        status: "success",
        started: 1,
        created: 1,
        cost: 0.2,
        duration: 60_000,
      },
      { status: "failed", started: 2, created: 2, cost: 0.1, duration: 30_000 },
      { status: "failed", started: 23.99, created: 24.5, cost: 0.03 },
      { status: "failed", started: 24.01, created: 24.01, cost: 0.07 },
      {
        status: "cancelled",
        started: 72,
        created: 72,
        cost: 0.05,
        duration: 5_000,
      },
      { status: "success", started: 73, created: 73, cost: null, duration: -1 },
      { status: "success", created: 100, cost: 0.11, duration: 1_000 },
      { status: "success", started: 7 * 24 - 0.01, created: 7 * 24, cost: 0.4 },
      { status: "success", started: 7 * 24, created: 7 * 24, cost: 9 },
      {
        status: "failed",
        started: 240,
        created: 240,
        cost: 5,
        duration: 1_000,
      },
    ]);
    await insertRuns(db, requeued, [
      // Created eight days ago, started ten minutes ago: still the latest run.
      { status: "running", started: 1 / 6, created: 8 * 24 },
      { status: "pending", created: 5 * 24 },
      // A clock-skewed run in the future is the latest, but adds no bar.
      {
        status: "failed",
        started: -1,
        created: -1,
        cost: 0.5,
        duration: 100,
        error: "boom",
      },
      { status: "success", started: 300, created: 300, cost: 1 },
    ]);
    await db.pg.query(
      `insert into automation_dispatch_events(flow_id,outcome,reason,created_at) values
        ($1,'suppressed','budget',$2), ($1,'deferred',null,$3),
        ($4,'start_failed','quota',$5), ($4,'queued',null,$6)`,
      [busy, at(3), at(5), requeued, at(72), at(1)]
    );
    await insertRuns(db, retried, [
      // Retried a day later: created first, but the latest run to happen.
      { status: "success", started: 0.5, created: 30, cost: 0.3 },
      { status: "failed", started: 2, created: 2, error: "flaky" },
    ]);
    // Only runs older than the window: the latest one still names the status.
    await insertRuns(db, dormant, [
      { status: "success", started: 20 * 24, created: 20 * 24 },
      { status: "failed", started: 10 * 24, created: 10 * 24, error: "old" },
    ]);
    const flowIds = [busy, requeued, idle, retried, dormant];

    const { data, error } = await supabaseAdmin.rpc("flow_list_activity", {
      p_flow_ids: flowIds,
      p_now: new Date(NOW).toISOString(),
    });
    expect(error).toBeNull();
    const rows = (data ?? []) as Record<string, unknown>[];
    expect(rows).toHaveLength(flowIds.length);
    expect(new Set(rows.map((row) => row.flow_id))).toEqual(new Set(flowIds));
    for (const flowId of flowIds) {
      const row = rows.find((candidate) => candidate.flow_id === flowId);
      const expected = await rowPathSummary(flowId);
      expect(roundCosts(parseFlowRunActivityRow(row))).toEqual(
        roundCosts({
          runs_7d: expected.runs_7d,
          cost_7d_usd: expected.cost_7d_usd,
          avg_cost_per_run_usd: expected.avg_cost_per_run_usd,
          avg_duration_ms: expected.avg_duration_ms,
        })
      );
      expect(Number(row?.failed_24h)).toBe(expected.failed_24h);
    }
    // An automation without runs still gets a full row: an empty week, no
    // spend, and no latest run or pressure event.
    expect(rows.find((row) => row.flow_id === idle)).toEqual({
      flow_id: idle,
      runs_7d: Array.from({ length: 7 }, () => ({ total: 0, failed: 0 })),
      cost_7d_usd: expect.anything(),
      avg_cost_per_run_usd: null,
      avg_duration_ms: null,
      failed_24h: 0,
      latest_run_id: null,
      latest_window_run_id: null,
      latest_reason_event_id: null,
    });
    expect(Number(rows.find((row) => row.flow_id === idle)?.cost_7d_usd)).toBe(
      0
    );

    const listed = await listOwnedFlowsWithSummaries("owner");
    for (const flowId of flowIds) {
      expect(pickSummary(listed.find((flow) => flow.id === flowId))).toEqual(
        pickSummary(await rowPathSummary(flowId))
      );
    }
  });

  it("should load the list in the same number of queries for any number of automations", async () => {
    const first = await insertFlow(db, "First");
    await insertRuns(db, first, [
      { status: "success", started: 1, created: 1, cost: 0.2 },
    ]);
    await listOwnedFlowsWithSummaries("owner");

    db.statements.length = 0;
    await listOwnedFlowsWithSummaries("owner");
    const oneFlow = db.statements.length;

    for (const name of ["Second", "Third", "Fourth"]) {
      const flowId = await insertFlow(db, name);
      await insertRuns(db, flowId, [
        { status: "failed", started: 2, created: 2, cost: 0.1 },
      ]);
    }
    db.statements.length = 0;
    await listOwnedFlowsWithSummaries("owner");

    expect(db.statements.length).toBe(oneFlow);
  });
});

it("should let only the service role call flow_list_activity after the full migration chain", async () => {
  const db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: Object.fromEntries(
      Object.entries(SHIM_TYPE_PARSERS).map(([oid, parse]) => [
        Number(oid),
        parse,
      ])
    ),
  });
  try {
    expect(
      (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
    ).toBe(true);
    const signature = "public.flow_list_activity(uuid[], timestamptz)";
    const { rows } = await db.query<{ service: boolean; public: boolean }>(
      `select has_function_privilege('service_role', $1, 'execute') as service,
              coalesce((select proacl::text ~ '[{,]=[a-zA-Z]*X' from pg_proc
                         where oid = $1::regprocedure), true) as public`,
      [signature]
    );
    expect(rows[0]).toEqual({ service: true, public: false });

    const empty = await db.query<{ cost_7d_usd: number; runs_7d: unknown }>(
      "select * from public.flow_list_activity(array[gen_random_uuid()], now())"
    );
    expect(empty.rows).toHaveLength(1);
    expect(empty.rows[0].cost_7d_usd).toBe(0);
    expect(empty.rows[0].runs_7d).toHaveLength(7);
  } finally {
    await db.close();
  }
}, 60_000);
