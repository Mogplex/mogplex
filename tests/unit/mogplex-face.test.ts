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
import { pathExtents } from "../support/path-extents";

const root = path.join(import.meta.dirname, "..", "..");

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

test("should widen and shut the eyes inside the open arrow's own box", () => {
  // The swaps must stay where the mark's cut-outs are, or a blink would move
  // the eye. `wide` fills the arrow's box; `shut` is its middle row.
  for (const [index, openPath] of MOGPLEX_FACE_EYES.open.entries()) {
    const open = pathExtents(openPath);
    const shut = pathExtents(MOGPLEX_FACE_EYES.shut[index]);

    assert.deepEqual(pathExtents(MOGPLEX_FACE_EYES.wide[index]), open);
    assert.deepEqual(shut, {
      minX: open.minX,
      maxX: open.maxX,
      minY: open.minY + 1,
      maxY: open.maxY - 1,
    });
  }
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
