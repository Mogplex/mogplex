import { getViewportForBounds, type Rect } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import {
  FLOW_CANVAS_MIN_ZOOM,
  FLOW_FIT_VIEW_OPTIONS,
  flowFitViewOptions,
  type FlowFitPadding,
} from "./fit-view";

type Pane = { width: number; height: number };

/** The viewport ReactFlow's fitView settles on for these bounds and options. */
function fit(bounds: Rect, pane: Pane, options = FLOW_FIT_VIEW_OPTIONS) {
  return getViewportForBounds(
    bounds,
    pane.width,
    pane.height,
    options.minZoom,
    options.maxZoom,
    options.padding
  );
}

function insidePane(bounds: Rect, pane: Pane, options = FLOW_FIT_VIEW_OPTIONS) {
  const { x, y, zoom } = fit(bounds, pane, options);
  const left = bounds.x * zoom + x;
  const top = bounds.y * zoom + y;
  return (
    left >= 0 &&
    top >= 0 &&
    left + bounds.width * zoom <= pane.width &&
    top + bounds.height * zoom <= pane.height
  );
}

// start -> Reviewer A -> Reviewer B -> end, 260px cards 328px apart: the
// e2e keyboard fixture's graph.
const FOUR_NODE_ROW: Rect = { x: 120, y: 160, width: 1244, height: 120 };
// Trigger and one agent.
const TWO_NODE_ROW: Rect = { x: 120, y: 160, width: 588, height: 120 };
// The canvas left at 1440×900 with the palette and the inspector docked.
const NARROW_PANE: Pane = { width: 840, height: 640 };
const WIDE_PANE: Pane = { width: 1600, height: 900 };

describe("flowFitViewOptions", () => {
  it("should keep a four-node row wholly inside a canvas narrowed by the palette and inspector", () => {
    expect(insidePane(FOUR_NODE_ROW, NARROW_PANE)).toBe(true);
  });

  it("should not enlarge a two-node graph past its real size in a wide pane", () => {
    expect(fit(TWO_NODE_ROW, WIDE_PANE).zoom).toBe(1);
  });

  it("should keep a ten-node row inside the narrow canvas too", () => {
    const tenNodes: Rect = {
      x: 120,
      y: 160,
      width: 9 * 328 + 260,
      height: 120,
    };
    expect(insidePane(tenNodes, NARROW_PANE)).toBe(true);
  });

  it("should stop at the canvas's own floor for a graph too wide to fit", () => {
    const wide: Rect = { x: 0, y: 0, width: 20_000, height: 120 };
    expect(fit(wide, NARROW_PANE).zoom).toBe(FLOW_CANVAS_MIN_ZOOM);
  });

  it("should keep the canvas zoom range when a fit sets its own margin", () => {
    const composerClear: FlowFitPadding = {
      top: "40px",
      left: "40px",
      right: "40px",
      bottom: "180px",
    };
    const options = flowFitViewOptions(composerClear);
    expect(options).toMatchObject({
      minZoom: FLOW_FIT_VIEW_OPTIONS.minZoom,
      maxZoom: FLOW_FIT_VIEW_OPTIONS.maxZoom,
    });
    expect(insidePane(FOUR_NODE_ROW, NARROW_PANE, options)).toBe(true);
  });
});
