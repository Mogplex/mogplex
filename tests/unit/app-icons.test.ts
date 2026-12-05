import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  MOGPLEX_MARK_PATH,
  MOGPLEX_MARK_VIEWBOX,
} from "../../components/brand/mogplex-mark";
import { SOCIAL_IMAGE } from "../../lib/seo";

const root = path.join(import.meta.dirname, "..", "..");
// The dark app ground, as in viewport.themeColor in app/layout.tsx.
const APP_DARK_GROUND = "#0b0c0b";

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string) {
  const bytes = readFileSync(path.join(root, file));
  assert.equal(bytes.toString("ascii", 1, 4), "PNG", `${file} is not a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

/** The square sizes stored in an ICO directory (a 0 byte means 256). */
function icoSizes(file: string) {
  const bytes = readFileSync(path.join(root, file));
  assert.equal(bytes.readUInt16LE(2), 1, `${file} is not an icon resource`);
  const sizes: number[] = [];
  for (let index = 0; index < bytes.readUInt16LE(4); index++) {
    sizes.push(bytes[6 + index * 16] || 256);
  }
  return sizes;
}

/** The bounding box of a path made only of M, H, V and Z commands. */
function pathExtents(d: string) {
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

test("should keep the mark on its 11 by 10 grid, centred in the view box", () => {
  const extents = pathExtents(MOGPLEX_MARK_PATH);
  const [boxX, boxY, boxWidth, boxHeight] =
    MOGPLEX_MARK_VIEWBOX.split(" ").map(Number);

  assert.deepEqual(extents, { minX: 0, maxX: 11, minY: 0, maxY: 10 });
  assert.equal(boxX + boxWidth / 2, (extents.minX + extents.maxX) / 2);
  assert.equal(boxY + boxHeight / 2, (extents.minY + extents.maxY) / 2);
});

test("should paint the manifest chrome in the app's dark ground", async () => {
  const { default: manifest } = await import("../../app/manifest");
  const metadata = manifest();

  assert.equal(metadata.theme_color, APP_DARK_GROUND);
  assert.equal(metadata.background_color, APP_DARK_GROUND);
});

test("should ship manifest icon files at the sizes the manifest declares", async () => {
  const { default: manifest } = await import("../../app/manifest");

  for (const icon of manifest().icons ?? []) {
    assert.equal(pngSize(path.join("public", icon.src)), icon.sizes, icon.src);
  }
});

test("should ship the favicon with 16, 32 and 48 pixel images", () => {
  assert.deepEqual(icoSizes("public/favicon.ico"), [16, 32, 48]);
});

test("should ship the touch and logo icons at their conventional sizes", () => {
  assert.equal(pngSize("app/apple-icon.png"), "180x180");
  assert.equal(pngSize("public/icon.png"), "512x512");
});

test("should ship a social image that matches the declared size and stays small", () => {
  assert.equal(
    pngSize("app/opengraph-image.png"),
    `${SOCIAL_IMAGE.width}x${SOCIAL_IMAGE.height}`
  );
  assert.ok(
    statSync(path.join(root, "app/opengraph-image.png")).size < 300_000
  );
});
