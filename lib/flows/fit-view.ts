import type { FitViewOptions } from "@xyflow/react";

/**
 * The automations canvas's own zoom floor: the ReactFlow `minZoom` on the
 * editor canvas. A fit may zoom out this far, so the whole graph lands inside
 * the pane however much room the palette and inspector leave it.
 */
export const FLOW_CANVAS_MIN_ZOOM = 0.1;

/** A fit never enlarges past 100%, so a two-node graph keeps its real size. */
export const FLOW_FIT_MAX_ZOOM = 1;

/** The editor's margin around a fitted graph. */
export const FLOW_FIT_PADDING = 0.2;

export type FlowFitPadding = NonNullable<FitViewOptions["padding"]>;

/**
 * Options for every fit on the automations canvas: first load, Layout, the
 * zoom controls, a replay and leaving it, and a patch or version diff. Only
 * the margin differs between them; the zoom range is the canvas's own.
 */
export function flowFitViewOptions(padding: FlowFitPadding = FLOW_FIT_PADDING) {
  return {
    padding,
    minZoom: FLOW_CANVAS_MIN_ZOOM,
    maxZoom: FLOW_FIT_MAX_ZOOM,
  };
}

/** The editor's fit: the canvas's zoom range with the editor's margin. */
export const FLOW_FIT_VIEW_OPTIONS = flowFitViewOptions();
