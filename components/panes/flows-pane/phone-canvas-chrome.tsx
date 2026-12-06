"use client"

import { Panel, type Node, type ReactFlowInstance } from "@xyflow/react"
import { CanvasZoomPill } from "./canvas-zoom"

/** The board's phone canvas: 60%, graph centred, its top just under the chip row. */
export const PHONE_CANVAS_ZOOM = 0.6
const PHONE_CANVAS_TOP = 56

const PHONE_CANVAS_GUTTER = 16

/**
 * The phone's first view of a graph: 60%, its top just under the chip row,
 * centred when it fits the screen and starting at its left edge when it does
 * not, rather than the desktop fit that shrinks a long graph to a sliver.
 */
export function placeGraphForPhone<N extends Node>(instance: Pick<ReactFlowInstance<N>, "getNodes" | "getNodesBounds" | "setViewport">, width: number) {
  const bounds = instance.getNodesBounds(instance.getNodes())
  const graphWidth = bounds.width * PHONE_CANVAS_ZOOM
  const x = graphWidth + PHONE_CANVAS_GUTTER * 2 <= width
    ? width / 2 - (bounds.x + bounds.width / 2) * PHONE_CANVAS_ZOOM
    : PHONE_CANVAS_GUTTER - bounds.x * PHONE_CANVAS_ZOOM
  void instance.setViewport({ x, y: PHONE_CANVAS_TOP - bounds.y * PHONE_CANVAS_ZOOM, zoom: PHONE_CANVAS_ZOOM })
}

/**
 * Canvas chrome on a phone: the read-only chip top left and the zoom control
 * top right (− 60% + and a view menu). Rendered inside ReactFlow.
 */
export function PhoneCanvasChrome() {
  return (
    <>
      <Panel position="top-left" className="flows-phone-panel">
        <span data-testid="flow-phone-read-only" className="flows-phone-readonly">
          Read-only on a phone
        </span>
      </Panel>
      <Panel position="top-right" className="flows-phone-panel">
        <CanvasZoomPill resetZoom={PHONE_CANVAS_ZOOM} testId="flow-phone-zoom" />
      </Panel>
    </>
  )
}
