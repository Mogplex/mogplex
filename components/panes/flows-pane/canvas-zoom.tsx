"use client"

import { useReactFlow, useViewport } from "@xyflow/react"
import { ControlSlider } from "iconoir-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FLOW_FIT_VIEW_OPTIONS } from "@/lib/flows/fit-view"
import "./canvas-zoom.css"

/**
 * The board's zoom pill: − {zoom}% + and a view menu (Fit to screen, Zoom to
 * 100%). The value resets to `resetZoom`: 100% on a desktop, the phone's 60%
 * placement on a phone. Rendered inside ReactFlow.
 */
export function CanvasZoomPill({ resetZoom, testId }: { resetZoom: number; testId: string }) {
  const reactFlow = useReactFlow()
  const { zoom } = useViewport()

  return (
    <div role="group" aria-label="Zoom" data-testid={testId} className="app-segmented flows-zoom-pill">
      <button type="button" className="app-seg" aria-label="Zoom out" onClick={() => void reactFlow.zoomOut()}>
        −
      </button>
      <button
        type="button"
        className="app-seg flows-zoom-value"
        aria-label={`Reset zoom to ${Math.round(resetZoom * 100)}%`}
        onClick={() => void reactFlow.zoomTo(resetZoom)}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="app-seg" aria-label="Zoom in" onClick={() => void reactFlow.zoomIn()}>
        +
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="app-seg" aria-label="View options">
          <ControlSlider aria-hidden="true" className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="flows-theme w-44">
          <DropdownMenuItem onSelect={() => void reactFlow.fitView(FLOW_FIT_VIEW_OPTIONS)}>Fit to screen</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void reactFlow.zoomTo(1)}>Zoom to 100%</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
