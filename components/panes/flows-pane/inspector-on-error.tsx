"use client"

import { cn } from "@/lib/utils"

export interface InspectorOnErrorProps {
  /** Whether the node's error port is connected to a handler. */
  routed: boolean
  /** Disconnects the error route, so a failure stops the run. */
  onStopRun: () => void
  /** Opens the node picker for a new error handler, at the pointer. */
  onRouteToHandler: (clientX: number, clientY: number) => void
}

const CHIP_CLASS =
  "inline-flex h-7 items-center rounded-sm border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"

/**
 * What happens when this step fails: stop the run, or follow the error
 * route to a handler. The route is the node's error edge, so the choice and
 * the canvas never disagree.
 */
export function InspectorOnError({ routed, onStopRun, onRouteToHandler }: InspectorOnErrorProps) {
  const chip = (checked: boolean) =>
    cn(
      CHIP_CLASS,
      checked
        ? "border-foreground/40 bg-accent text-foreground"
        : "border-border bg-secondary text-muted-foreground hover:text-foreground",
    )
  return (
    <div className="space-y-1.5">
      <div id="flow-agent-on-error" className="text-[11px] font-medium text-muted-foreground">On error</div>
      <div role="radiogroup" aria-labelledby="flow-agent-on-error" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          role="radio"
          aria-checked={!routed}
          onClick={() => {
            if (routed) onStopRun()
          }}
          className={chip(!routed)}
        >
          Stop run
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={routed}
          onClick={(event) => {
            if (!routed) onRouteToHandler(event.clientX, event.clientY)
          }}
          className={chip(routed)}
        >
          Route to handler
        </button>
      </div>
    </div>
  )
}
