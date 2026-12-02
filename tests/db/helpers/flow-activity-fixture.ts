import { readFile } from "node:fs/promises";
import { createAutomationDb } from "./mcp-automation-fixture";

const FLOW_LIST_ACTIVITY_MIGRATION = new URL(
  "../../../neon/migrations/20261202090000_flow_list_activity.sql",
  import.meta.url
);

/**
 * The automation fixture plus the job run and dispatch event columns the
 * automations list reads, and the `flow_list_activity` function it calls.
 */
export async function createFlowActivityDb() {
  const db = await createAutomationDb();
  await db.pg.exec(`
    alter table job_runs add column error text, add column started_at timestamptz,
      add column created_at timestamptz default now(), add column last_start_attempt_at timestamptz,
      add column cost_usd numeric(14,8), add column duration_ms integer;
    create table automation_dispatch_events(id uuid primary key default gen_random_uuid(),
      job_run_id uuid, trigger_id uuid, flow_id uuid, outcome text, reason text,
      created_at timestamptz default now());
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role;
      end if;
    end $$;
  `);
  await db.pg.exec(await readFile(FLOW_LIST_ACTIVITY_MIGRATION, "utf8"));
  return db;
}
