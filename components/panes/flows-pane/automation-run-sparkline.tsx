import { SPARKLINE_HEIGHT, SPARKLINE_WIDTH, sparklinePoints } from "@/lib/flows/run-sparkline"
import type { FlowRunActivityDay } from "@/lib/types"

/**
 * Seven days of runs as the board's 64px line. Days with a failed run carry a
 * red dot; a week without failures marks its last day instead.
 */
export function AutomationRunSparkline({ days }: { days: FlowRunActivityDay[] | undefined }) {
  if (!days || days.every((day) => day.total === 0)) {
    return <span className="text-[var(--text-4)]">No runs</span>
  }
  const points = sparklinePoints(days)
  const total = days.reduce((sum, day) => sum + day.total, 0)
  const failed = days.reduce((sum, day) => sum + day.failed, 0)
  const failedPoints = points.filter((point) => point.failed)
  const last = points.at(-1)
  return (
    <svg
      role="img"
      aria-label={`${total} run${total === 1 ? "" : "s"} in 7 days, ${failed} failed`}
      data-testid="automation-run-sparkline"
      viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
      width={SPARKLINE_WIDTH}
      height={SPARKLINE_HEIGHT}
      className="block overflow-visible"
    >
      <polyline
        points={points.map((point) => `${point.x},${point.y}`).join(" ")}
        fill="none"
        stroke="var(--text-3)"
        strokeWidth={1.25}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {failedPoints.length > 0
        ? failedPoints.map((point) => <circle key={point.x} data-failed="true" cx={point.x} cy={point.y} r={2} fill="var(--bad)" />)
        : last ? <circle cx={last.x} cy={last.y} r={1.75} fill="var(--text-1)" /> : null}
    </svg>
  )
}
