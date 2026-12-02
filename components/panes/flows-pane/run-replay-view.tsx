"use client"

import { getRunActionDescriptors, type FlowRunAction } from "@/lib/flows/run-presentation"
import { getRunInvocation } from "@/lib/flows/run-presentation-invocation"
import type { FlowRunRecord } from "@/lib/types"
import type { ActiveRunActions } from "../run-action-buttons"
import { InspectorThisRun } from "./inspector-this-run"
import type { InspectorReplayTabs } from "./inspector-panel"
import { RunReplayBanner } from "./run-replay-banner"
import { RunReplayDrawer } from "./run-replay-drawer"
import type { RunReplayState } from "./use-run-replay"

type RetryProps = {
  activeRunActions: ActiveRunActions
  onRunAction: (jobId: string, action: FlowRunAction) => void
}

function retryState(replay: RunReplayState, { activeRunActions, onRunAction }: RetryProps) {
  const run = replay.run
  return {
    canRetry: Boolean(run && getRunActionDescriptors(run).some((descriptor) => descriptor.action === "requeue")),
    retrying: Boolean(run && activeRunActions[run.id] === "requeue"),
    onRetry: () => {
      if (run) onRunAction(run.id, "requeue")
    },
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : error ? "This run could not be loaded." : null
}

/** The replay banner, fed from the replayed run. */
export function ReplayBanner({ replay, scope, ...retry }: { replay: RunReplayState; scope: string | undefined } & RetryProps) {
  const run = replay.run
  const failed = replay.endFrame.failedStep
  const stepLabel = failed?.label ?? (run?.status === "running" ? replay.endFrame.currentStep?.label ?? null : null)
  const sandboxHref = run ? getRunInvocation({ ...run, ai_calls: replay.aiCalls ?? [] }, scope).sandboxHref : null
  return (
    <RunReplayBanner
      run={run}
      stepLabel={stepLabel}
      loadError={errorMessage(replay.loadError)}
      sandboxHref={sandboxHref}
      {...retryState(replay, retry)}
      onOpenDetails={() => replay.setDetailsOpen(true)}
      onExit={replay.exitReplay}
    />
  )
}

/** The runs drawer while replaying; picking a step selects its node. */
export function ReplayDrawer({
  replay,
  flowRuns,
  selectedNodeId,
  onSelectNode,
}: {
  replay: RunReplayState
  flowRuns: FlowRunRecord[]
  selectedNodeId: string | null
  onSelectNode: (nodeId: string) => void
}) {
  const selectedStep = selectedNodeId ? replay.steps.findLast((step) => step.nodeId === selectedNodeId) : undefined
  return (
    <RunReplayDrawer
      flowRuns={flowRuns}
      run={replay.run}
      steps={replay.steps}
      frame={replay.frame}
      logs={replay.logs}
      outputStep={selectedStep ?? replay.frame.currentStep}
      tab={replay.drawerTab}
      onTabChange={replay.setDrawerTab}
      expanded={replay.drawerExpanded}
      onExpandedChange={replay.setDrawerExpanded}
      onSelectRun={replay.enterRun}
      onCursorChange={replay.setCursor}
      onSelectStep={(index) => {
        const step = replay.steps[index]
        replay.setCursor(index + 1)
        if (step) onSelectNode(step.nodeId)
      }}
    />
  )
}

/** The inspector's Config | This run tabs while a run is replayed. */
export function replayInspectorTabs(
  replay: RunReplayState,
  { scope, selectedNodeId, ...retry }: { scope: string | undefined; selectedNodeId: string | null } & RetryProps
): InspectorReplayTabs | null {
  const run = replay.run
  if (!replay.active || !run) return null
  return {
    active: replay.inspectorTab,
    onChange: replay.setInspectorTab,
    content: (
      <InspectorThisRun
        run={run}
        aiCalls={replay.aiCalls}
        nodeId={selectedNodeId}
        step={selectedNodeId ? replay.steps.findLast((step) => step.nodeId === selectedNodeId) ?? null : null}
        scope={scope}
        {...retryState(replay, retry)}
      />
    ),
  }
}
