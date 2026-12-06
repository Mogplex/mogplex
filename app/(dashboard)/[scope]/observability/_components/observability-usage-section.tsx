import type { ReactNode } from "react";
import { Clock } from "iconoir-react";
import type { ObservabilityStats } from "@/hooks/use-observability";
import { StatTiles } from "@/components/kit/stat-tiles";
import { MetricCell } from "./observability-metric-components";
import { formatTokens } from "@/lib/observability/formatters";
import {
  formatCount,
  formatDollars,
  formatElapsed,
  formatHoursMinutes,
} from "@/lib/observability/observe-format";

// Copy below hardcodes tunable operational constants. If one of these
// changes, update the matching text:
// - 10-min cost reconciliation: trigger/reconcile-ai-call-costs.ts cron
// - 1-hour reconciliation staleness: reconciliationStaleBefore (app/api/observability/stats/route.ts)

/** "Usage and cost" over five tiles; `rangeControl` replaces the range text where the head's date range is hidden. */
export function UsageAndCost({
  summary,
  rangeLabel,
  rangeControl,
}: {
  summary: ObservabilityStats["summary"];
  rangeLabel: string;
  rangeControl?: ReactNode;
}) {
  const hasCalls = summary.total_calls > 0;

  return (
    <section aria-labelledby="usage-summary-heading" data-testid="observe-usage-summary">
      <div className="app-section-label">
        <h2 id="usage-summary-heading" className="m-0 text-xs font-normal text-[var(--text-3)]">
          Usage and cost
        </h2>
        {rangeControl ? <div className="ml-auto">{rangeControl}</div> : <span className="app-meta">{rangeLabel}</span>}
      </div>
      <StatTiles className="observe-tiles">
        <MetricCell
          label="AI calls"
          value={formatCount(summary.total_calls)}
          detail={`${formatCount(summary.calls_today)} today`}
          info="AI calls that started inside the selected range. The detail shows calls since midnight UTC."
        />
        <MetricCell
          label="Tokens used"
          value={formatTokens(summary.total_tokens)}
          detail={`${formatTokens(summary.tokens_today)} today`}
          info="Input, cache, and output tokens summed across calls in the selected range."
        />
        <MetricCell
          label="Known cost"
          value={formatDollars(summary.total_cost)}
          detail={`${formatDollars(summary.cost_today)} today`}
          info="Known per-call costs in the selected range. Calls still awaiting gateway reconciliation contribute nothing until their final cost arrives."
        />
        <MetricCell
          label="Call success"
          value={hasCalls ? `${summary.success_rate}%` : "No calls"}
          detail={
            hasCalls
              ? `${formatElapsed(summary.avg_duration_ms)} average`
              : "No activity in range"
          }
          info="Calls that finished successfully as a share of all calls in the selected range."
        />
        <MetricCell
          label="Sandbox time"
          value={formatHoursMinutes(summary.sandbox_time_ms)}
          detail={`${formatCount(summary.sandbox_active)} active · ${formatCount(summary.sandbox_total)} total`}
          info="Sandbox lifetime overlapping the selected range. Active and total counts are current and all-time respectively."
        />
      </StatTiles>
    </section>
  );
}

/** One neutral line under the usage tiles while gateway costs are still arriving. */
export function ReconciliationNotice({ pending }: { pending: number | null }) {
  if (pending === null || pending === 0) return null;

  return (
    <p className="observe-recon" data-testid="observe-reconciliation">
      <Clock aria-hidden="true" />
      <span>
        {formatCount(pending)} {pending === 1 ? "call" : "calls"} awaiting cost
        reconciliation. Gateway costs reconcile every 10 minutes; missing cost
        is not zero.
      </span>
    </p>
  );
}
