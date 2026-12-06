import { describe, expect, it } from "vitest";
import { sparklinePoints } from "./run-sparkline";

const day = (total: number, failed = 0) => ({ total, failed });

describe("sparklinePoints", () => {
  it("should place the busiest day at the top and the quietest at the bottom", () => {
    // The board's own example: 6,7,6,7,5,3,2.
    const points = sparklinePoints(
      [6, 7, 6, 7, 5, 3, 2].map((total) => day(total))
    );
    expect(points.map((point) => [point.x, point.y])).toEqual([
      [0, 5.2],
      [10.7, 2],
      [21.3, 5.2],
      [32, 2],
      [42.7, 8.4],
      [53.3, 14.8],
      [64, 18],
    ]);
  });

  it("should flag days with a failed run", () => {
    const points = sparklinePoints([day(3), day(4, 1), day(2, 2)]);
    expect(points.map((point) => point.failed)).toEqual([false, true, true]);
  });

  it("should run a flat week through the middle", () => {
    const points = sparklinePoints([day(3), day(3), day(3)]);
    expect(points.every((point) => point.y === 10)).toBe(true);
  });

  it("should return nothing for no days", () => {
    expect(sparklinePoints([])).toEqual([]);
  });
});
