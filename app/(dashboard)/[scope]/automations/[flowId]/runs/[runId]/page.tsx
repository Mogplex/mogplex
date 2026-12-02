import { FlowsPane } from "@/components/panes/flows-pane"

/** A run link: the editor opened straight into that run's replay. */
export default async function AutomationRunReplayPage({
  params,
}: {
  params: Promise<{ scope: string; flowId: string; runId: string }>
}) {
  const { flowId, runId } = await params
  return (
    <div className="h-full min-h-0">
      <FlowsPane flowId={flowId} runId={runId} />
    </div>
  )
}
