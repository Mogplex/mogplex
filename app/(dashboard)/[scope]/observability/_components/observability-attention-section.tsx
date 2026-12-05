import { StatTile, StatTiles } from "@/components/kit/stat-tiles";
import {
  STAT_TONE_VALUE_CLASSES,
  type StatTone,
} from "@/lib/observability/stat-card-tone";
import { MetricLabel, SignalButton } from "./observability-metric-components";
import { formatDuration } from "@/lib/observability/formatters";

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

export function hasCurrentRunIssue(
  failedInRange: number,
  stalePending: number
) {
  return failedInRange > 0 || stalePending > 0;
}

export function shouldReviewRunSuccess(
  runSuccessTone: StatTone | undefined,
  hasCurrentIssue: boolean
) {
  return runSuccessTone === "failure" && !hasCurrentIssue;
}

export function hasAttentionItems({
  hasCurrentIssue,
  successNeedsReview,
}: {
  hasCurrentIssue: boolean;
  successNeedsReview: boolean;
}) {
  return hasCurrentIssue || successNeedsReview;
}

const ATTENTION_ROW =
  "block w-full rounded-lg px-3 py-1.5 text-left transition-[background-color] duration-150 hover:bg-[var(--wash)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

export function CurrentAttention({
  failedInRange,
  stalePending,
  startFailedInRange,
  deferredInRange,
  oldestPendingMs,
  runSuccessTone,
  onInspectRuns,
}: {
  failedInRange: number;
  stalePending: number;
  startFailedInRange: number;
  deferredInRange: number;
  oldestPendingMs: number;
  runSuccessTone?: StatTone;
  onInspectRuns: InspectRuns;
}) {
  const hasCurrentIssue = hasCurrentRunIssue(failedInRange, stalePending);
  const successNeedsReview = shouldReviewRunSuccess(
    runSuccessTone,
    hasCurrentIssue
  );
  const hasAttentionItem = hasAttentionItems({
    hasCurrentIssue,
    successNeedsReview,
  });

  return (
    <div className="mt-2" data-testid="observe-run-history">
      <div className="app-section-label">Run history</div>
      <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
        {failedInRange > 0 ? (
          <button
            type="button"
            className={ATTENTION_ROW}
            onClick={() => onInspectRuns("failed")}
          >
            <span className="block text-xs font-medium text-[var(--accent-red)]">
              {countLabel(
                failedInRange,
                "run remains failed",
                "runs remain failed"
              )}
            </span>
            <span className="app-meta mt-0.5 block">
              View the run and its latest result.
            </span>
          </button>
        ) : null}
        {stalePending > 0 ? (
          <button
            type="button"
            className={ATTENTION_ROW}
            onClick={() => onInspectRuns("repairable_pending")}
          >
            <span className="block text-xs font-medium text-[var(--accent-amber)]">
              {countLabel(
                stalePending,
                "delayed run",
                "delayed runs"
              )}
            </span>
            <span className="app-meta mt-0.5 block">
              Oldest has waited {formatDuration(oldestPendingMs)}.
            </span>
          </button>
        ) : null}
        {successNeedsReview ? (
          <button
            type="button"
            className={ATTENTION_ROW}
            onClick={() => onInspectRuns("failed")}
          >
            <span className="block text-xs font-medium text-[var(--accent-red)]">
              Some runs did not succeed
            </span>
            <span className="app-meta mt-0.5 block">
              Inspect failed verdicts in the selected range.
            </span>
          </button>
        ) : null}
        {!hasAttentionItem ? (
          <div className="px-3 py-1.5">
            <span className="block text-xs font-medium text-[var(--accent-green)]">
              No failed or delayed runs
            </span>
            <span className="app-meta mt-0.5 block">
              {deferredInRange > 0
                ? `${countLabel(deferredInRange, "delayed start attempt")} retried automatically.`
                : startFailedInRange > 0
                  ? "Past start failures remain available in operational history."
                  : "No failed or delayed runs appear in this view."}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Five tiles: run success for the range, then the four operational signals,
 * each a button into the table that explains its number.
 */
export function OperationalSignals({
  runSuccessRate,
  runSuccessTone,
  runsConcludedInRange,
  runsRepairedInRange,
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
  runSuccessTone?: StatTone;
  runsConcludedInRange: number;
  runsRepairedInRange: number;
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
    <>
      <div className="sr-only">Operational signals</div>
      <StatTiles className="lg:grid-cols-5" data-testid="observe-signals">
        <StatTile
          label={
            <MetricLabel
              label="Run success"
              info="Successful runs as a share of runs that reached a verdict inside the selected window. Pending, running, and cancelled runs are excluded."
            />
          }
          value={
            <span className={runSuccessTone ? STAT_TONE_VALUE_CLASSES[runSuccessTone] : undefined}>
              {runSuccessRate === null ? "No verdicts" : `${runSuccessRate}%`}
            </span>
          }
          meta={
            <span className="block truncate">
              {countLabel(runsConcludedInRange, "concluded run")} ·{" "}
              {countLabel(runsRepairedInRange, "repaired run")}
            </span>
          }
        />
        <SignalButton
          label="Prevented"
          value={String(suppressedInRange)}
          detail={countLabel(
            suppressedInRange,
            "event not run",
            "events not run"
          )}
          ariaLabel={`Inspect ${countLabel(
            suppressedInRange,
            "prevented event",
            "prevented events"
          )}`}
          onClick={() => onInspectPressure("suppressed")}
        />
        <SignalButton
          label="Delayed"
          value={String(deferredInRange)}
          detail={countLabel(
            deferredInRange,
            "start attempt retried",
            "start attempts retried"
          )}
          ariaLabel={`Inspect ${countLabel(
            deferredInRange,
            "delayed start attempt",
            "delayed start attempts"
          )}`}
          tone={deferredInRange > 0 ? "warn" : undefined}
          onClick={() => onInspectPressure("deferred")}
        />
        <SignalButton
          label="Start failures"
          value={String(startFailedInRange)}
          detail={countLabel(
            startFailedInRange,
            "failed start attempt",
            "failed start attempts"
          )}
          ariaLabel={`Inspect ${countLabel(
            startFailedInRange,
            "failed start attempt",
            "failed start attempts"
          )}`}
          tone={startFailedInRange > 0 ? "failure" : undefined}
          onClick={() => onInspectPressure("start_failed")}
        />
        <SignalButton
          label="Oldest waiting"
          value={pendingRuns > 0 ? formatDuration(oldestPendingMs) : "None"}
          detail={`${countLabel(pendingRuns, "pending run")} · ${stalePending} stale`}
          ariaLabel={`Inspect ${countLabel(pendingRuns, "pending run")}`}
          tone={stalePending > 0 ? "warn" : undefined}
          onClick={() => onInspectRuns("pending")}
        />
      </StatTiles>
    </>
  );
}
