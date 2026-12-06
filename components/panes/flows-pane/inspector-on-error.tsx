"use client"

export interface InspectorOnErrorProps {
  /** Whether the node's error port is connected to a handler. */
  routed: boolean
  /** Disconnects the error route, so a failure stops the run. */
  onStopRun: () => void
  /** Opens the node picker for a new error handler, at the pointer. */
  onRouteToHandler: (clientX: number, clientY: number) => void
}

/**
 * What happens when this step fails: stop the run, or follow the error
 * route to a handler. The route is the node's error edge, so the choice and
 * the canvas never disagree.
 */
export function InspectorOnError({ routed, onStopRun, onRouteToHandler }: InspectorOnErrorProps) {
  return (
    <div className="app-field">
      <div id="flow-agent-on-error" className="app-field-label">On error</div>
      <div role="radiogroup" aria-labelledby="flow-agent-on-error" className="flows-on-error flex flex-wrap gap-1.5">
        <button
          type="button"
          role="radio"
          aria-checked={!routed}
          onClick={() => {
            if (routed) onStopRun()
          }}
          className="app-chip"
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
          className="app-chip"
        >
          Route to handler
        </button>
      </div>
    </div>
  )
}
