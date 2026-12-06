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

/**
 * The opening zoom never drops below this, so 232px cards stay legible when a
 * flow opens. Manual zoom keeps the canvas's own floor.
 */
export const FLOW_OPEN_MIN_ZOOM = 0.8;

/** Margin between a graph that does not fit and the canvas's top-left edge. */
export const FLOW_OPEN_GUTTER = 48;

type Rect = { x: number; y: number; width: number; height: number };

/**
 * The viewport a flow opens at: the editor's fit, capped at 100% and held at
 * 80% or more. Along each axis the graph is centred when it fits at that zoom
 * and starts at the gutter when it does not, so a large graph opens on its
 * top-left corner and the user pans or zooms out from there.
 */
export function openingViewport(
  bounds: Rect,
  pane: { width: number; height: number },
  padding: number = FLOW_FIT_PADDING
) {
  const fit = Math.min(
    pane.width / (bounds.width * (1 + padding)),
    pane.height / (bounds.height * (1 + padding))
  );
  const zoom = Math.min(FLOW_FIT_MAX_ZOOM, Math.max(FLOW_OPEN_MIN_ZOOM, fit));
  const place = (start: number, size: number, room: number) =>
    size * zoom + FLOW_OPEN_GUTTER * 2 <= room
      ? room / 2 - (start + size / 2) * zoom
      : FLOW_OPEN_GUTTER - start * zoom;
  return {
    x: place(bounds.x, bounds.width, pane.width),
    y: place(bounds.y, bounds.height, pane.height),
    zoom,
  };
}
