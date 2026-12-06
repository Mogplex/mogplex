"use client"

import { useState } from "react"
import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from "@xyflow/react"
import { Plus } from "iconoir-react"
import { cn } from "@/lib/utils"
import { isRecord } from "@/lib/flows/run-presentation"
import { getOrganicEdgePath } from "@/lib/flows/organic-edge-path"
import type { FlowRenderableEdgeData } from "./types"

export function edgeToneClass(tone: FlowRenderableEdgeData["tone"]) {
  switch (tone) {
    case "success":
      return "flows-edge-tone-success"
    case "danger":
      return "flows-edge-tone-danger"
    case "condition":
      return "flows-edge-tone-condition"
    case "alternate":
      return "flows-edge-tone-alternate"
    case "parallel":
      return "flows-edge-tone-parallel"
    case "join":
      return "flows-edge-tone-join"
    case "default":
    default:
      return "flows-edge-tone-default"
  }
}

/** A proposed edge is dashed in the accent; one a patch drops is dotted red. */
const PATCH_DASH: Record<NonNullable<FlowRenderableEdgeData["patch"]>, string> = {
  added: "5 4",
  removed: "2 4",
}

function patchStroke(patch: FlowRenderableEdgeData["patch"]) {
  if (patch === "added") return "var(--primary)"
  if (patch === "removed") return "var(--flows-tone-danger)"
  return undefined
}

/**
 * A graph edge. Hovering it darkens the path and offers a "+"
 * that opens the node picker and splices the chosen node into this edge.
 * Error routes are dashed and keep the neutral stroke; the node's labelled
 * error port says what they are.
 */
export function FlowSemanticEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
  data,
}: EdgeProps) {
  const [hovered, setHovered] = useState(false)
  const edgeData = isRecord(data) ? data as FlowRenderableEdgeData : undefined
  const isErrorRoute = edgeData?.tone === "danger"
  const toneClass = isErrorRoute ? "flows-edge-tone-default" : edgeToneClass(edgeData?.tone)
  const [edgePath, labelX, labelY] = getOrganicEdgePath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })
  const showInsert = Boolean(edgeData?.onInsertMenu) && (hovered || selected)
  const replay = edgeData?.replay
  // The run's path is drawn in text-2 over the resting text-4 edges; the
  // failed node and its footer say where it stopped.
  const replayStroke = replay === "taken" || replay === "error" ? "var(--text-2)" : undefined

  return (
    <>
      <g
        data-testid={`flow-edge-${id}`}
        data-hovered={hovered ? "true" : undefined}
        data-replay={replay}
        className={cn(hovered && "flows-edge-hovered", replay === "untaken" && "flows-edge-replay-untaken")}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <BaseEdge
          id={`${id}-foreground`}
          path={edgePath}
          markerEnd={markerEnd}
          interactionWidth={24}
          className={cn("flows-edge-path-foreground", toneClass)}
          style={{
            // Inline, because React Flow's unlayered stroke rule outranks ours.
            stroke: hovered ? "var(--text-2)" : (patchStroke(edgeData?.patch) ?? replayStroke),
            strokeWidth: selected || hovered || replayStroke ? 2 : 1.5,
            strokeDasharray: edgeData?.patch ? PATCH_DASH[edgeData.patch] : isErrorRoute ? "4 4" : undefined,
            opacity: edgeData?.patch === "removed" ? 0.6 : undefined,
          }}
        />
      </g>
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan pointer-events-none absolute"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          <div
            className="pointer-events-auto relative flex items-center gap-2"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            {edgeData?.label ? (
              <span className={`flows-edge-label ${toneClass}`}>
                {edgeData.label}
              </span>
            ) : null}
            {showInsert ? (
              <>
                <button
                  type="button"
                  data-testid={`flow-edge-insert-${id}`}
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    edgeData?.onInsertMenu?.(edgeData.edgeId, event.clientX, event.clientY)
                  }}
                  className="flows-edge-insert"
                  aria-label="Insert node on edge"
                >
                  <Plus aria-hidden />
                </button>
                {hovered ? (
                  <span role="tooltip" className="flows-edge-hint">
                    Insert node · <span className="font-mono text-muted-foreground">Tab</span>
                  </span>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
