import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadJobRunReconcileCandidates } from "@/lib/workflows/job-run-runtime-reconcile";

describe("loadJobRunReconcileCandidates", () => {
  let pg: PGlite;
  let previousFrom: PropertyDescriptor | undefined;

  beforeEach(async () => {
    pg = await PGlite.create();
    previousFrom = Object.getOwnPropertyDescriptor(supabaseAdmin, "from");
    await pg.exec(`
      create table job_runs (
        id text primary key, status text, assignment_id text, trigger_id text,
        flow_id text, flow_version_id text, retry_of_job_run_id text,
        runtime_provider text, runtime_run_id text, workflow_run_id text,
        created_at timestamptz, started_at timestamptz, completed_at timestamptz,
        duration_ms integer, error text, cancel_requested_at timestamptz,
        cancelled_at timestamptz, cancel_reason text, cancel_error text, metadata jsonb
      );
      insert into job_runs
        (id, status, runtime_provider, runtime_run_id, workflow_run_id,
         created_at, started_at, cancel_requested_at, cancelled_at)
      values
        ('running-with-handle', 'running', 'trigger', 'run_a', null,
         now(), now() - interval '1 hour', null, null),
        ('running-no-handle', 'running', 'trigger', null, null,
         now(), now() - interval '3 hours', null, null),
        ('running-workflow', 'running', 'workflow', null, 'wrun_c',
         now(), now() - interval '5 hours', null, null),
        ('running-trigger-workflow-id', 'running', 'trigger', null, 'wrun_f',
         now(), now() - interval '5 hours', null, null),
        ('finished', 'success', 'trigger', 'run_d', null,
         now(), now() - interval '5 hours', null, null),
        ('cancel-requested', 'pending', 'trigger', null, null,
         now(), null, now() - interval '1 minute', null),
        ('cancel-lost-to-success', 'success', 'trigger', 'run_h', null,
         now(), now() - interval '5 hours', now() - interval '3 hours', null),
        ('cancel-done', 'cancelled', 'trigger', 'run_g', null,
         now(), now() - interval '5 hours', now() - interval '2 hours',
         now() - interval '2 hours');
    `);
    const db = createPostgrestShim({
      query: async (sql, values) => {
        const result = await pg.query(sql, values);
        return { rows: result.rows as Record<string, unknown>[] };
      },
    });
    Object.defineProperty(supabaseAdmin, "from", {
      configurable: true,
      value: db.from.bind(db),
    });
  });

  afterEach(async () => {
    if (previousFrom)
      Object.defineProperty(supabaseAdmin, "from", previousFrom);
    else Reflect.deleteProperty(supabaseAdmin, "from");
    await pg.close();
  });

  it("should select open cancel requests and running Trigger jobs with or without a handle", async () => {
    const candidates = await loadJobRunReconcileCandidates(100);

    expect(candidates.map((row) => row.id)).toEqual([
      "cancel-requested",
      "running-no-handle",
      "running-with-handle",
    ]);
  });

  it("should keep the oldest running jobs when the batch is full", async () => {
    const candidates = await loadJobRunReconcileCandidates(2);

    expect(candidates.map((row) => row.id)).toEqual([
      "cancel-requested",
      "running-no-handle",
    ]);
  });
});
