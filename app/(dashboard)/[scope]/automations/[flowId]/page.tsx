import { FlowsPane } from "@/components/panes/flows-pane"

export default async function AutomationEditorPage({
  params,
}: {
  params: Promise<{ scope: string; flowId: string }>
}) {
  const { flowId } = await params
  return (
    <div className="h-full min-h-0">
      <FlowsPane flowId={flowId} />
    </div>
  )
}
