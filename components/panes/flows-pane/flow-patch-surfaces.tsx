"use client"

import { useMemo, type ReactNode } from "react"
import { FlowAssistantComposer, type FlowAssistantPatchReview } from "@/components/flows/flow-assistant-composer"
import { summarizeFlowGraphPatch } from "@/lib/flows/graph-patch"
import { checkPatchConnections, estimatePatchCostDelta, formatPatchCostDelta } from "@/lib/flows/graph-patch-review"
import type { Flow } from "@/lib/types"
import { EditorVersionList } from "./editor-version-list"
import { FlowPatchReviewPanel } from "./patch-review-panel"
import type { FlowGraphOverlayModel } from "./use-flow-graph-overlay"
import type { useFlowGraphOverlayActions } from "./use-flow-graph-overlay-actions"

export interface FlowPatchSurfacesParams {
  model: FlowGraphOverlayModel
  actions: ReturnType<typeof useFlowGraphOverlayActions>
  selectedFlow: Flow | undefined
  /** Whether the inspector has a node to show instead of the review. */
  hasSelectedNode: boolean
  averageRunCostUsd: number | null
  slackTeamIds: string[]
  githubConnected: boolean
  hasUnpublishedChanges: boolean
  lifecycleLabel: string
  /** A run is replayed: the draft is read-only, so versions wait too. */
  replaying: boolean
  /** Phone: the composer sits in the inspector sheet as one pill row. */
  sheet?: boolean
  /** The composer's focus shortcut as the platform writes it, "⌘I" or "Ctrl+I". */
  shortcutLabel: string
}

/**
 * The three places a patch or version diff shows up besides the canvas: the
 * assistant composer pinned at the foot of the inspector, the review in the
 * inspector above it, and the versions menu in the header.
 */
export function useFlowPatchSurfaces(params: FlowPatchSurfacesParams): {
  composer: ReactNode
  reviewPanel: ReactNode
  versionMenu: ReactNode
} {
  const { model, actions, selectedFlow } = params
  const { overlay, patch, draftGraph } = model
  const draftAgentCount = draftGraph?.nodes.filter((node) => node.type === "agent").length ?? 0

  const review = useMemo<FlowAssistantPatchReview | null>(() => {
    if (overlay?.kind !== "patch" || !patch) return null
    return {
      summary: overlay.summary,
      valid: overlay.valid,
      errors: overlay.errors,
      patch,
      base: overlay.base,
      next: overlay.graph,
      chips: summarizeFlowGraphPatch(patch),
      costDelta: formatPatchCostDelta(
        estimatePatchCostDelta({ patch, averageRunCostUsd: params.averageRunCostUsd, draftAgentCount }),
      ),
      connections: checkPatchConnections(patch, {
        slackTeamIds: params.slackTeamIds,
        githubConnected: params.githubConnected,
      }),
    }
  }, [draftAgentCount, overlay, params.averageRunCostUsd, params.githubConnected, params.slackTeamIds, patch])

  const closeAssistant = () => {
    if (overlay?.kind === "patch") actions.discard()
  }

  // The chat is always there except while a run is replayed. It stays mounted
  // through a version diff, so a half-typed request and the conversation
  // survive comparing a version.
  const composerShown = !params.replaying
  const composer = composerShown && selectedFlow && draftGraph ? (
    <FlowAssistantComposer
      key={selectedFlow.id}
      flowId={selectedFlow.id}
      graph={overlay?.kind === "patch" ? overlay.graph : draftGraph}
      review={review}
      onPropose={actions.propose}
      onApply={actions.applyDirected}
      onAccept={actions.accept}
      onDiscard={actions.discard}
      onClose={closeAssistant}
      variant={params.sheet ? "sheet" : "pinned"}
      shortcutLabel={params.shortcutLabel}
      // A request would turn the comparison into a patch of the draft, so
      // sending waits until the comparison is closed; the text stays.
      sendBlockedReason={overlay?.kind === "version" ? "Close the version comparison to ask for changes" : null}
    />
  ) : null

  const reviewPanel = overlay && !params.hasSelectedNode ? (
    <FlowPatchReviewPanel
      overlay={overlay}
      changes={model.changes}
      layoutDiffers={model.layoutDiffers}
      liveVersionId={selectedFlow?.published_version_id ?? null}
      onSelectChange={actions.selectChange}
      onRestore={actions.restoreVersion}
      onClose={actions.discard}
    />
  ) : null

  const versionMenu = selectedFlow ? (
    <EditorVersionList
      flowId={selectedFlow.id}
      hasUnpublishedChanges={params.hasUnpublishedChanges}
      lifecycleLabel={params.lifecycleLabel}
      blockedReason={
        params.replaying
          ? "Leave the run replay to compare versions."
          : overlay?.kind === "patch"
            ? "Apply or discard the proposal to compare versions."
            : null
      }
      activeVersionId={overlay?.kind === "version" ? overlay.version.id : null}
      onSelectVersion={actions.showVersion}
    />
  ) : null

  return { composer, reviewPanel, versionMenu }
}
