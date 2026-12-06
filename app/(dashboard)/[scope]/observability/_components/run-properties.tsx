import type { ObservabilityJobDetail } from "@/lib/types"
import { workDuration } from "@/lib/observability/work-presentation"
import { runCostLabel, runElapsed, runHarnessLabel } from "@/lib/observability/run-properties"

/**
 * The inspector's property list: one 28px row per fact, labels in a 72px
 * column, hairlines above and below. Harness, model and branch appear only
 * when the run recorded them.
 */
export function RunProperties({ run, branch, receivedAt }: {
  run: ObservabilityJobDetail; branch: string | null | undefined; receivedAt: string;
}) {
  const harness = runHarnessLabel(run.metadata)
  const model = run.latest_ai_call?.model ?? run.ai_calls.at(-1)?.model ?? null
  const elapsed = runElapsed(run.status, workDuration(run, Date.parse(receivedAt)), run.start_attempts)
  return (
    <dl className="observe-props" data-testid="observe-run-properties">
      <dt>Agent</dt><dd>{run.agent.name}</dd>
      {harness && <><dt>Harness</dt><dd>{harness}</dd></>}
      {model && <><dt>Model</dt><dd className="font-mono text-[12px]">{model}</dd></>}
      {branch && <><dt>Branch</dt><dd className="font-mono text-[12px]">{branch}</dd></>}
      <dt>Cost</dt><dd className="tabular-nums">{runCostLabel(run.status, run.cost_usd)}</dd>
      <dt>{elapsed.label}</dt><dd className="tabular-nums">{elapsed.value}</dd>
    </dl>
  )
}
