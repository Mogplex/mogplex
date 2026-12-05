"use client";

import type { ObservabilityStats } from "@/hooks/use-observability";
import type { ActivityDateRangePreset } from "@/lib/observability/activity-date-range";
import { successTone } from "@/lib/observability/stat-card-tone";
import { getAutomationHealthStatus } from "@/lib/observability/automation-health";
import { Chip } from "@/components/kit/controls";
import { HEALTH_STATES } from "./observability-metric-components";
import {
  countLabel,
  CurrentAttention,
  OperationalSignals,
  type InspectPressure,
  type InspectRuns,
} from "./observability-attention-section";
import {
  UsageAndCost,
  ReconciliationNotice,
} from "./observability-usage-section";
import { LoadingSummary } from "./observability-summary-loading";

// Re-export types for consumers of this module
export type {
  PressureOutcome,
  RunDrilldown,
} from "./observability-attention-section";

const RANGE_LABELS: Record<ActivityDateRangePreset, string> = {
  today: "today",
  "7d": "the last 7 days",
  "30d": "the last 30 days",
  mtd: "this month",
  prev_month: "last month",
  custom: "the selected range",
};

/**
 * The health strip: a one-line verdict, five stat tiles (run success and the
 * four operational signals, each a drill-down into the table behind it) and
 * the run-history rows that need a decision.
 */
export function ObservabilitySummary({
  summary,
  rangePreset,
  onInspectPressure,
  onInspectRuns,
  showUsage = true,
}: {
  summary?: ObservabilityStats["summary"];
  rangePreset?: ActivityDateRangePreset;
  onInspectPressure: InspectPressure;
  onInspectRuns: InspectRuns;
  showUsage?: boolean;
}) {
  if (!summary) return <LoadingSummary />;

  const rangeLabel = rangePreset
    ? RANGE_LABELS[rangePreset]
    : "the last 24 hours";
  const stalePending = summary.job_runs_stale_pending;
  const failedInRange = summary.job_runs_failed_in_range;
  const suppressedInRange = summary.suppressed_in_range;
  const deferredInRange = summary.deferred_in_range;
  const startFailedInRange = summary.start_failed_in_range;
  const oldestPendingMs = summary.oldest_pending_age_ms;
  const runSuccessRate = summary.job_runs_success_rate_in_range;
  const runsConcludedInRange = summary.job_runs_concluded_in_range;

  const runSuccessTone =
    runSuccessRate === null ? undefined : successTone(runSuccessRate);
  const healthStatus = getAutomationHealthStatus({
    failedInRange,
    stalePending,
    runSuccessRate,
  });
  const healthState = HEALTH_STATES[healthStatus];
  return (
    <div className="space-y-4">
      <section
        aria-labelledby="automation-health-heading"
        data-testid="observe-health"
      >
        <div className="app-section-label h-auto min-h-9 flex-wrap gap-x-3 gap-y-1 py-1">
          <h2
            id="automation-health-heading"
            className="m-0 text-xs font-medium text-[var(--text-1)]"
          >
            Automation health
          </h2>
          <Chip className={healthState.className}>{healthState.label}</Chip>
          <span className="app-meta !ml-0">
            {countLabel(summary.job_runs_running, "running run")} ·{" "}
            {countLabel(summary.job_runs_pending, "pending run")} ·{" "}
            {summary.job_runs_total} tracked all time
          </span>
        </div>

        <OperationalSignals
          runSuccessRate={runSuccessRate}
          runSuccessTone={runSuccessTone}
          runsConcludedInRange={runsConcludedInRange}
          runsRepairedInRange={summary.job_runs_repaired_in_range}
          suppressedInRange={suppressedInRange}
          deferredInRange={deferredInRange}
          startFailedInRange={startFailedInRange}
          pendingRuns={summary.job_runs_pending}
          stalePending={stalePending}
          oldestPendingMs={oldestPendingMs}
          onInspectPressure={onInspectPressure}
          onInspectRuns={onInspectRuns}
        />

        <CurrentAttention
          failedInRange={failedInRange}
          stalePending={stalePending}
          startFailedInRange={startFailedInRange}
          deferredInRange={deferredInRange}
          oldestPendingMs={oldestPendingMs}
          runSuccessTone={runSuccessTone}
          onInspectRuns={onInspectRuns}
        />
      </section>

      {showUsage && <><UsageAndCost summary={summary} rangeLabel={rangeLabel} />
      <ReconciliationNotice pending={summary.reconciliation_pending} /></>}
    </div>
  );
}
