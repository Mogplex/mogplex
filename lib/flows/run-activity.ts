import type { FlowRunActivity, FlowRunActivityDay } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Width of the activity window the automations list summarizes, in days. */
export const FLOW_RUN_ACTIVITY_DAYS = 7;

export type ActivityRun = {
  status: string | null;
  started_at?: string | null;
  created_at?: string | null;
  // numeric columns arrive as strings from Postgres.
  cost_usd?: number | string | null;
  duration_ms?: number | string | null;
};

function toFiniteNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mean(values: number[]) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function isFinished(run: ActivityRun) {
  return run.status === "success" || run.status === "failed";
}

/**
 * Mean cost and duration of the finished runs given, skipping runs that did
 * not record the value. The editor header uses this on the recent runs it has
 * already loaded; the list uses it on the seven-day window.
 */
export function averageFinishedRun(runs: readonly ActivityRun[]) {
  const finished = runs.filter(isFinished);
  return {
    costUsd: mean(
      finished.flatMap((run) => {
        const cost = toFiniteNumber(run.cost_usd);
        return cost === null ? [] : [cost];
      })
    ),
    durationMs: mean(
      finished.flatMap((run) => {
        const duration = toFiniteNumber(run.duration_ms);
        return duration === null || duration < 0 ? [] : [duration];
      })
    ),
  };
}

/**
 * Buckets runs into seven rolling 24h windows ending at `now` and totals
 * their spend. Runs outside the window are ignored.
 *
 * The automations list computes the same values in SQL with the
 * `flow_list_activity` function
 * (neon/migrations/20261202090000_flow_list_activity.sql). Change both
 * together; tests/db/flow-list-activity-rpc.test.ts checks they agree.
 */
export function summarizeFlowRunActivity(
  runs: readonly ActivityRun[],
  now = Date.now()
): FlowRunActivity {
  const days: FlowRunActivityDay[] = Array.from(
    { length: FLOW_RUN_ACTIVITY_DAYS },
    () => ({ total: 0, failed: 0 })
  );
  const inWindow: ActivityRun[] = [];

  for (const run of runs) {
    const when = run.started_at || run.created_at;
    if (!when) continue;
    const age = now - new Date(when).getTime();
    if (!Number.isFinite(age) || age < 0) continue;
    const daysAgo = Math.floor(age / DAY_MS);
    if (daysAgo >= FLOW_RUN_ACTIVITY_DAYS) continue;
    const bucket = days[FLOW_RUN_ACTIVITY_DAYS - 1 - daysAgo];
    if (!bucket) continue;
    bucket.total += 1;
    if (run.status === "failed") bucket.failed += 1;
    inWindow.push(run);
  }

  const cost7d = inWindow.reduce(
    (sum, run) => sum + (toFiniteNumber(run.cost_usd) ?? 0),
    0
  );
  const average = averageFinishedRun(inWindow);

  return {
    runs_7d: days,
    cost_7d_usd: cost7d,
    avg_cost_per_run_usd: average.costUsd,
    avg_duration_ms: average.durationMs,
  };
}

function emptyWeek(): FlowRunActivityDay[] {
  return Array.from({ length: FLOW_RUN_ACTIVITY_DAYS }, () => ({
    total: 0,
    failed: 0,
  }));
}

function numberOrNull(value: unknown) {
  return typeof value === "number" || typeof value === "string"
    ? toFiniteNumber(value)
    : null;
}

function parseRunDays(value: unknown): FlowRunActivityDay[] {
  if (!Array.isArray(value) || value.length !== FLOW_RUN_ACTIVITY_DAYS) {
    return emptyWeek();
  }
  const days: FlowRunActivityDay[] = [];
  for (const day of value) {
    if (typeof day !== "object" || day === null) return emptyWeek();
    const total = numberOrNull((day as { total?: unknown }).total);
    const failed = numberOrNull((day as { failed?: unknown }).failed);
    if (total === null || failed === null) return emptyWeek();
    days.push({ total, failed });
  }
  return days;
}

/**
 * Reads one row of the `flow_list_activity` database function into the
 * list's activity fields. Numerics may arrive as strings; a missing or
 * malformed row reads as a week without runs.
 */
export function parseFlowRunActivityRow(
  row: Record<string, unknown> | null | undefined
): FlowRunActivity {
  return {
    runs_7d: parseRunDays(row?.runs_7d),
    cost_7d_usd: numberOrNull(row?.cost_7d_usd) ?? 0,
    avg_cost_per_run_usd: numberOrNull(row?.avg_cost_per_run_usd),
    avg_duration_ms: numberOrNull(row?.avg_duration_ms),
  };
}
