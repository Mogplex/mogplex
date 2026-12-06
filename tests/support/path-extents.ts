/** The bounding box of an SVG path made only of M, H, V and Z commands. */
export function pathExtents(d: string) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [, command, args] of d.matchAll(/([MHVZ])([^MHVZ]*)/g)) {
    const values = args.trim().split(/\s+/).filter(Boolean).map(Number);
    switch (command) {
      case "M": {
        xs.push(values[0]);
        ys.push(values[1]);

        break;
      }
      case "H": {
        xs.push(...values);

        break;
      }
      case "V": {
        ys.push(...values);

        break;
      }
      // No default
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}
