import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { SOCIAL_IMAGE } from "../../lib/seo";

const root = path.join(import.meta.dirname, "..", "..");
const ICON_GROUND = "#151515";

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

test("should paint the manifest chrome in the icon's ground colour", async () => {
  const { default: manifest } = await import("../../app/manifest");
  const metadata = manifest();

  assert.equal(metadata.theme_color, ICON_GROUND);
  assert.equal(metadata.background_color, ICON_GROUND);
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
