import {
  summarizeEntityDispatchEvents,
  type AutomationDispatchEventOutcome,
} from "@/lib/automation-dispatch";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import {
  loadOwnedFlow as loadOwnedFlowProd,
  serializeFlowRow,
} from "@/lib/flows/server";
import {
  isFlowsE2ETestMode,
  listOwnedFlowsWithSummaries as listOwnedFlowsWithSummariesTest,
} from "@/lib/flows/test-store";
import { summarizeEntityJobRuns } from "@/lib/job-runs";
import { parseFlowRunActivityRow } from "@/lib/flows/run-activity";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Flow } from "@/lib/types";
import { unwrapOrThrow, unwrapRowsOrThrow } from "@/lib/flows/supabase-result";

type FlowJobRunRow = {
  id: string;
  flow_id: string | null;
  status: string | null;
  error: string | null;
  started_at: string | null;
  created_at: string | null;
  last_start_attempt_at: string | null;
};

type FlowDispatchEventRow = {
  id: string;
  job_run_id: string | null;
  trigger_id: string | null;
  flow_id: string | null;
  outcome: AutomationDispatchEventOutcome;
  reason: string | null;
  created_at: string;
};

/** One row of the `flow_list_activity` database function. */
type FlowListActivityRow = Record<string, unknown> & {
  flow_id: string;
  failed_24h: number | string | null;
  latest_run_id: string | null;
  latest_window_run_id: string | null;
  latest_reason_event_id: string | null;
};

function uniqueIds(ids: ReadonlyArray<string | null | undefined>): string[] {
  return Array.from(
    new Set(ids.filter((id): id is string => typeof id === "string"))
  );
}

/**
 * An "active" flow with no published_version_id is inconsistent. Reloading it
 * through the single-flow path repairs the pointer as a side effect; the result
 * is keyed by id so the caller can substitute the repaired rows.
 */
async function repairInconsistentFlows(
  userId: string,
  flows: readonly {
    id: string;
    status?: string | null;
    published_version_id?: string | null;
  }[]
): Promise<Map<string, Flow>> {
  const repairedFlowMap = new Map<string, Flow>();

  const inconsistentFlowIds = flows
    .filter((flow) => flow.status === "active" && !flow.published_version_id)
    .map((flow) => flow.id);

  if (inconsistentFlowIds.length === 0) return repairedFlowMap;

  const repairedFlows = await Promise.all(
    inconsistentFlowIds.map((flowId) => loadOwnedFlowProd(userId, flowId))
  );

  for (const repaired of repairedFlows) {
    if (repaired) {
      repairedFlowMap.set(repaired.id, repaired);
    }
  }

  return repairedFlowMap;
}

export async function listOwnedFlowsWithSummaries(userId: string) {
  if (isFlowsE2ETestMode()) {
    return listOwnedFlowsWithSummariesTest(userId);
  }

  const flows = unwrapOrThrow(
    await supabaseAdmin
      .from("flows")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
  );

  if (!flows?.length) {
    return [];
  }

  const repairedFlowMap = await repairInconsistentFlows(userId, flows);

  const effectiveFlows = flows.map(
    (flow) => repairedFlowMap.get(flow.id as string) ?? flow
  );

  const publishedVersionIds = effectiveFlows
    .map((flow) => flow.published_version_id)
    .filter(Boolean) as string[];
  const flowIds = effectiveFlows.map((flow) => flow.id);

  // Per-flow aggregates (the 7-day run bars, spend, averages, and 24h
  // failures) come from one database call over every flow, so the list never
  // reads a busy automation's whole week of runs. Rows are still read in full
  // only where a summary needs the row itself: each flow's active runs, its
  // latest run, and its latest pressure event.
  const runSelect =
    "id, flow_id, status, error, started_at, created_at, last_start_attempt_at";
  const eventSelect =
    "id, job_run_id, trigger_id, flow_id, outcome, reason, created_at";
  const now = Date.now();
  const windowStartIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const [versionsResult, activeRunRows, activityResult, windowEventRows] =
    await Promise.all([
      publishedVersionIds.length > 0
        ? supabaseAdmin
            .from("flow_versions")
            .select("*")
            .in("id", publishedVersionIds)
        : Promise.resolve({ data: [], error: null }),
      fetchAllRows(
        () =>
          supabaseAdmin
            .from("job_runs")
            .select(runSelect)
            .in("flow_id", flowIds)
            .in("status", ["pending", "running"]),
        "created_at",
        "active flow job runs"
      ),
      supabaseAdmin.rpc("flow_list_activity", {
        p_flow_ids: flowIds,
        p_now: new Date(now).toISOString(),
      }),
      fetchAllRows(
        () =>
          supabaseAdmin
            .from("automation_dispatch_events")
            .select(eventSelect)
            .in("flow_id", flowIds)
            .gte("created_at", windowStartIso),
        "created_at",
        "recent flow dispatch events"
      ),
    ]);

  const activityByFlow = new Map(
    unwrapRowsOrThrow<FlowListActivityRow>(activityResult).map((row) => [
      row.flow_id,
      row,
    ])
  );
  const latestRunIds = uniqueIds(
    Array.from(activityByFlow.values()).flatMap((row) => [
      row.latest_run_id,
      row.latest_window_run_id,
    ])
  );
  const latestEventIds = uniqueIds(
    Array.from(activityByFlow.values()).map((row) => row.latest_reason_event_id)
  );
  const [latestRunsResult, latestEventsResult] = await Promise.all([
    latestRunIds.length > 0
      ? supabaseAdmin.from("job_runs").select(runSelect).in("id", latestRunIds)
      : Promise.resolve({ data: [], error: null }),
    latestEventIds.length > 0
      ? supabaseAdmin
          .from("automation_dispatch_events")
          .select(eventSelect)
          .in("id", latestEventIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const versionsById = new Map(
    unwrapRowsOrThrow(versionsResult).map((version) => [version.id, version])
  );

  const jobRunById = new Map<string, FlowJobRunRow>();
  for (const row of [
    ...activeRunRows,
    ...unwrapRowsOrThrow(latestRunsResult),
  ] as FlowJobRunRow[]) {
    jobRunById.set(row.id, row);
  }
  const allEvents = new Map<string, FlowDispatchEventRow>();
  for (const event of [
    ...windowEventRows,
    ...unwrapRowsOrThrow(latestEventsResult),
  ] as FlowDispatchEventRow[]) {
    allEvents.set(event.id, event);
  }

  // Group once so each flow's summary reads its own rows instead of scanning
  // every run and event per flow.
  const runsByFlow = groupBy(Array.from(jobRunById.values()), (run) => [
    run.flow_id,
  ]);
  const eventsByFlow = groupBy(Array.from(allEvents.values()), (event) => [
    event.flow_id,
    event.job_run_id ? jobRunById.get(event.job_run_id)?.flow_id : null,
  ]);

  return effectiveFlows.map((flow) => {
    const runs = runsByFlow.get(flow.id) ?? [];
    const events = eventsByFlow.get(flow.id) ?? [];
    const activity = activityByFlow.get(flow.id);
    const runSummary = summarizeEntityJobRuns(runs, now);
    return {
      ...("published_version" in flow
        ? flow
        : serializeFlowRow(
            flow,
            flow.published_version_id
              ? (versionsById.get(flow.published_version_id) ?? null)
              : null
          )),
      ...runSummary,
      // Failures in the last 24h span runs the list no longer reads. The
      // function returns a row for every id it is given, so the fallback to
      // the rows read here only applies if that contract breaks.
      failed_24h: activity
        ? Number(activity.failed_24h ?? 0)
        : runSummary.failed_24h,
      ...summarizeEntityDispatchEvents(events, now),
      ...parseFlowRunActivityRow(activity),
    };
  });
}

/** Buckets rows under each distinct non-empty key, keeping row order. */
function groupBy<T>(
  rows: readonly T[],
  keysOf: (row: T) => ReadonlyArray<string | null | undefined>
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    for (const key of new Set(keysOf(row))) {
      if (!key) continue;
      const group = groups.get(key);
      if (group) group.push(row);
      else groups.set(key, [row]);
    }
  }
  return groups;
}
