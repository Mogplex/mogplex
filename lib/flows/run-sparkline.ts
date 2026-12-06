import type { FlowRunActivityDay } from "@/lib/types";

/** The board's sparkline box: 64 x 20, the line kept 2px inside top and bottom. */
export const SPARKLINE_WIDTH = 64;
export const SPARKLINE_HEIGHT = 20;
const INSET = 2;

export type SparklinePoint = { x: number; y: number; failed: boolean };

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * Seven daily run totals as points on the sparkline, oldest at the left. The
 * busiest day sits at the top and the quietest at the bottom; a flat week
 * runs through the middle. Days with a failed run are flagged.
 */
export function sparklinePoints(
  days: readonly FlowRunActivityDay[]
): SparklinePoint[] {
  if (days.length === 0) return [];
  const totals = days.map((day) => day.total);
  const max = Math.max(...totals);
  const min = Math.min(...totals);
  const step = days.length > 1 ? SPARKLINE_WIDTH / (days.length - 1) : 0;
  const usable = SPARKLINE_HEIGHT - INSET * 2;
  return days.map((day, index) => ({
    x: round1(index * step),
    y:
      max === min
        ? SPARKLINE_HEIGHT / 2
        : round1(INSET + ((max - day.total) / (max - min)) * usable),
    failed: day.failed > 0,
  }));
}
