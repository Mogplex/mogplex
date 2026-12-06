import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MOGPLEX_FACE_EYES,
  MogplexFace,
} from "../../components/brand/mogplex-face";
import {
  MOGPLEX_MARK_BODY_PATH,
  MOGPLEX_MARK_EYE_PATHS,
  MOGPLEX_MARK_PATH,
  MOGPLEX_MARK_VIEWBOX,
} from "../../components/brand/mogplex-mark";

const root = path.join(import.meta.dirname, "..", "..");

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

test("should cut the mark's eyes out of the body the face animates", () => {
  assert.equal(
    MOGPLEX_MARK_PATH,
    `${MOGPLEX_MARK_BODY_PATH}${MOGPLEX_MARK_EYE_PATHS.join("")}`
  );
  assert.deepEqual(pathExtents(MOGPLEX_MARK_BODY_PATH), {
    minX: 0,
    maxX: 11,
    minY: 0,
    maxY: 10,
  });
});

test("should keep every eye shape one cell inside the body at every gaze", () => {
  // The face steps the eyes one cell left, right and down, so each shape
  // needs a cell of body on those sides, and its top row never meets the ears.
  for (const [shape, paths] of Object.entries(MOGPLEX_FACE_EYES)) {
    for (const d of paths) {
      const extents = pathExtents(d);
      assert.ok(extents.minX >= 1 && extents.maxX <= 10, `${shape} ${d}`);
      assert.ok(extents.minY >= 4 && extents.maxY <= 8, `${shape} ${d}`);
      assert.ok(
        Number.isInteger(extents.minX) && Number.isInteger(extents.maxY)
      );
    }
  }
});

test("should draw the face on the mark's view box with the three eye shapes", () => {
  const markup = renderToStaticMarkup(
    createElement(MogplexFace, { mood: "thinking" })
  );

  assert.ok(markup.includes(`viewBox="${MOGPLEX_MARK_VIEWBOX}"`));
  assert.ok(markup.includes('data-mood="thinking"'));
  assert.ok(markup.includes(`d="${MOGPLEX_MARK_BODY_PATH}"`));
  for (const shape of ["open", "wide", "shut"] as const) {
    assert.ok(markup.includes(`class="mogplex-eyes-${shape}"`), shape);
    for (const d of MOGPLEX_FACE_EYES[shape]) {
      assert.ok(markup.includes(`d="${d}"`), d);
    }
  }
});

test("should style every eye group the face renders and nothing it no longer does", () => {
  const css = readFileSync(path.join(root, "app/globals.css"), "utf8");

  for (const shape of ["open", "wide", "shut"] as const) {
    assert.ok(css.includes(`.mogplex-eyes-${shape}`), shape);
  }
  assert.doesNotMatch(css, /mogplex-eyes-(tri|circle|square)/);
});
