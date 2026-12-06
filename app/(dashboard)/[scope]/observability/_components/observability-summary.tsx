"use client";

import type { ObservabilityStats } from "@/hooks/use-observability";
import { formatCount } from "@/lib/observability/observe-format";
import {
  OperationalSignals,
  type InspectPressure,
  type InspectRuns,
} from "./observability-attention-section";
import { LoadingSummary } from "./observability-summary-loading";

// Re-export types for consumers of this module
export type {
  PressureOutcome,
  RunDrilldown,
} from "./observability-attention-section";

/**
 * The Runs tab's health strip: "Automation health" with the live run counts
 * at the end, then five stat tiles (run success and the four operational
 * signals, each a drill-down into the table behind it).
 */
export function ObservabilitySummary({
  summary,
  onInspectPressure,
  onInspectRuns,
}: {
  summary?: ObservabilityStats["summary"];
  onInspectPressure: InspectPressure;
  onInspectRuns: InspectRuns;
}) {
  if (!summary) return <LoadingSummary />;

  return (
    <section
      aria-labelledby="automation-health-heading"
      data-testid="observe-health"
    >
      <div className="app-section-label">
        <h2
          id="automation-health-heading"
          className="m-0 flex-none whitespace-nowrap text-xs font-normal text-[var(--text-3)]"
        >
          Automation health
        </h2>
        <span className="app-meta min-w-0 truncate">
          {formatCount(summary.job_runs_running)} running ·{" "}
          {formatCount(summary.job_runs_pending)} pending ·{" "}
          {formatCount(summary.job_runs_total)} tracked all time
        </span>
      </div>

      <OperationalSignals
        runSuccessRate={summary.job_runs_success_rate_in_range}
        runsConcludedInRange={summary.job_runs_concluded_in_range}
        suppressedInRange={summary.suppressed_in_range}
        deferredInRange={summary.deferred_in_range}
        startFailedInRange={summary.start_failed_in_range}
        pendingRuns={summary.job_runs_pending}
        stalePending={summary.job_runs_stale_pending}
        oldestPendingMs={summary.oldest_pending_age_ms}
        onInspectPressure={onInspectPressure}
        onInspectRuns={onInspectRuns}
      />
    </section>
  );
}
