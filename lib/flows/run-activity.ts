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
