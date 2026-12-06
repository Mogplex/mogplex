import { describe, expect, it } from "vitest";
import { FLOW_OPEN_GUTTER, openingViewport } from "./fit-view";

const pane = { width: 1000, height: 700 };

describe("openingViewport", () => {
  it("should open a small graph at 100%, centred, when it fits", () => {
    const viewport = openingViewport(
      { x: 0, y: 0, width: 400, height: 200 },
      pane
    );
    expect(viewport.zoom).toBe(1);
    expect(viewport.x).toBe(300);
    expect(viewport.y).toBe(250);
  });

  it("should open between 80% and 100% when the fit lands there", () => {
    const viewport = openingViewport(
      { x: 0, y: 0, width: 900, height: 300 },
      pane
    );
    expect(viewport.zoom).toBeCloseTo(1000 / (900 * 1.2));
    expect(viewport.zoom).toBeGreaterThanOrEqual(0.8);
  });

  it("should hold 80% and start at the top-left when the graph is too large", () => {
    const viewport = openingViewport(
      { x: 100, y: 60, width: 2400, height: 1600 },
      pane
    );
    expect(viewport.zoom).toBe(0.8);
    expect(viewport.x).toBe(FLOW_OPEN_GUTTER - 100 * 0.8);
    expect(viewport.y).toBe(FLOW_OPEN_GUTTER - 60 * 0.8);
  });

  it("should centre the axis that fits and anchor the one that does not", () => {
    const viewport = openingViewport(
      { x: 0, y: 0, width: 232, height: 2000 },
      pane
    );
    expect(viewport.zoom).toBe(0.8);
    expect(viewport.x).toBe(500 - 116 * 0.8);
    expect(viewport.y).toBe(FLOW_OPEN_GUTTER);
  });
});
