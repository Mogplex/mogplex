import { StatTile, StatTiles } from "@/components/kit/stat-tiles";
import { formatCount, formatElapsed } from "@/lib/observability/observe-format";
import { SignalButton } from "./observability-metric-components";

export type PressureOutcome = "suppressed" | "deferred" | "start_failed";
export type RunDrilldown = "failed" | "pending" | "repairable_pending";
export type InspectPressure = (outcome: PressureOutcome) => void;
export type InspectRuns = (target: RunDrilldown) => void;

export function countLabel(
  count: number,
  singular: string,
  plural = `${singular}s`
) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Five neutral tiles: run success for the range, then the four operational
 * signals, each a button into the table that explains its number.
 */
export function OperationalSignals({
  runSuccessRate,
  runsConcludedInRange,
  suppressedInRange,
  deferredInRange,
  startFailedInRange,
  pendingRuns,
  stalePending,
  oldestPendingMs,
  onInspectPressure,
  onInspectRuns,
}: {
  runSuccessRate: number | null;
  runsConcludedInRange: number;
  suppressedInRange: number;
  deferredInRange: number;
  startFailedInRange: number;
  pendingRuns: number;
  stalePending: number;
  oldestPendingMs: number;
  onInspectPressure: InspectPressure;
  onInspectRuns: InspectRuns;
}) {
  return (
    <StatTiles className="observe-tiles" data-testid="observe-signals">
      <StatTile
        label="Run success"
        title="Successful runs as a share of runs that reached a verdict inside the selected window. Pending, running, and cancelled runs are excluded."
        value={runSuccessRate === null ? "No verdicts" : `${runSuccessRate}%`}
        meta={<span className="block truncate">{formatCount(runsConcludedInRange ?? 0)} concluded</span>}
      />
      <SignalButton
        label="Prevented"
        value={formatCount(suppressedInRange)}
        detail="Events not run"
        ariaLabel={`Inspect ${countLabel(suppressedInRange, "prevented event", "prevented events")}`}
        onClick={() => onInspectPressure("suppressed")}
      />
      <SignalButton
        label="Delayed"
        value={formatCount(deferredInRange)}
        detail="Starts retried"
        ariaLabel={`Inspect ${countLabel(deferredInRange, "delayed start attempt", "delayed start attempts")}`}
        onClick={() => onInspectPressure("deferred")}
      />
      <SignalButton
        label="Start failures"
        value={formatCount(startFailedInRange)}
        detail="Failed starts"
        ariaLabel={`Inspect ${countLabel(startFailedInRange, "failed start attempt", "failed start attempts")}`}
        onClick={() => onInspectPressure("start_failed")}
      />
      <SignalButton
        label="Oldest waiting"
        value={pendingRuns > 0 ? formatElapsed(oldestPendingMs) : "None"}
        detail={`${formatCount(pendingRuns)} pending · ${formatCount(stalePending)} stale`}
        ariaLabel={`Inspect ${countLabel(pendingRuns, "pending run")}`}
        onClick={() => onInspectRuns("pending")}
      />
    </StatTiles>
  );
}
