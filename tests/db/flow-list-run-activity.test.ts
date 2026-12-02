import { expect, it } from "vitest";
import { listOwnedFlowsWithSummaries } from "@/lib/flows/api-flow-list";
import type { FlowRunActivityDay } from "@/lib/types";
import { createAutomationDb } from "./helpers/mcp-automation-fixture";

const GRAPH = {
  nodes: [
    {
      id: "start",
      type: "start",
      position: { x: 0, y: 0 },
      data: { label: "PR opened", event: "pr_opened" },
    },
    {
      id: "end",
      type: "end",
      position: { x: 200, y: 0 },
      data: { label: "Done" },
    },
  ],
  edges: [{ id: "start-end", source: "start", target: "end" }],
};

it("summarizes each automation's last seven days of runs, cost, and duration for the list", async () => {
  const db = await createAutomationDb();
  try {
    await db.pg.exec(`
      alter table job_runs add column error text, add column started_at timestamptz,
        add column created_at timestamptz default now(), add column last_start_attempt_at timestamptz,
        add column cost_usd numeric(14,8), add column duration_ms integer;
      create table automation_dispatch_events(id uuid primary key default gen_random_uuid(),
        job_run_id uuid, trigger_id uuid, flow_id uuid, outcome text, reason text,
        created_at timestamptz default now());
    `);
    const busy = (
      await db.pg.query<{ id: string }>(
        "insert into flows(user_id,installation_id,name,status,draft_graph) values('owner',123,'Busy','inactive',$1) returning id",
        [JSON.stringify(GRAPH)]
      )
    ).rows[0];
    const idle = (
      await db.pg.query<{ id: string }>(
        "insert into flows(user_id,installation_id,name,status,draft_graph) values('owner',123,'Idle','inactive',$1) returning id",
        [JSON.stringify(GRAPH)]
      )
    ).rows[0];
    await db.pg.query(
      `insert into job_runs(flow_id,status,started_at,created_at,cost_usd,duration_ms) values
        ($1,'success',now()-interval '1 hour',now()-interval '1 hour',0.20,60000),
        ($1,'failed',now()-interval '2 hours',now()-interval '2 hours',0.10,30000),
        ($1,'success',now()-interval '3 days',now()-interval '3 days',0.30,null),
        ($1,'failed',now()-interval '10 days',now()-interval '10 days',5.00,1000)`,
      [busy.id]
    );

    const flows = await listOwnedFlowsWithSummaries("owner");
    const busySummary = flows.find((flow) => flow.id === busy.id);
    const idleSummary = flows.find((flow) => flow.id === idle.id);

    // The ten-day-old run falls outside the window: it adds no bar and no cost.
    expect(busySummary?.runs_7d).toEqual([
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 1, failed: 0 },
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 2, failed: 1 },
    ]);
    expect(busySummary?.cost_7d_usd).toBeCloseTo(0.6);
    expect(busySummary?.avg_cost_per_run_usd).toBeCloseTo(0.2);
    expect(busySummary?.avg_duration_ms).toBe(45_000);
    // The existing 24h summary still only counts the last day's failure.
    expect(busySummary?.failed_24h).toBe(1);
    expect(busySummary?.last_run_status).toBe("success");

    expect(
      idleSummary?.runs_7d?.every((day: FlowRunActivityDay) => day.total === 0)
    ).toBe(true);
    expect(idleSummary?.cost_7d_usd).toBe(0);
    expect(idleSummary?.avg_cost_per_run_usd).toBeNull();
  } finally {
    await db.close();
  }
});
