import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MOGPLEX_LOCKUP,
  MogplexLockup,
} from "../../components/brand/mogplex-lockup";
import { MOGPLEX_MARK_PATH } from "../../components/brand/mogplex-mark";
import {
  MOGPLEX_WORDMARK_BASELINE,
  MOGPLEX_WORDMARK_PATHS,
} from "../../components/brand/mogplex-wordmark";
import { brandmarkSvg, EMAIL_LOGOS } from "../../lib/brandmark-svg";
import { pngSize } from "../support/png-size";

const root = path.join(import.meta.dirname, "..", "..");

test("should draw the lockup from the mark and wordmark vectors", () => {
  const markup = renderToStaticMarkup(createElement(MogplexLockup));

  assert.match(markup, /role="img" aria-label="Mogplex"/);
  assert.ok(markup.includes(`d="${MOGPLEX_MARK_PATH}"`));
  for (const d of MOGPLEX_WORDMARK_PATHS) {
    assert.ok(markup.includes(`d="${d}"`), d.slice(0, 20));
  }
});

test("should sit the cat on the wordmark baseline in whole pixels", () => {
  const markup = renderToStaticMarkup(createElement(MogplexLockup));
  const catBottom = 10 * MOGPLEX_LOCKUP.cell;
  const wordmarkY =
    catBottom - MOGPLEX_WORDMARK_BASELINE * MOGPLEX_LOCKUP.wordmarkScale;

  assert.ok(Number.isInteger(MOGPLEX_LOCKUP.cell));
  assert.ok(markup.includes(`transform="scale(${MOGPLEX_LOCKUP.cell})"`));
  assert.ok(
    markup.includes(
      `translate(${11 * MOGPLEX_LOCKUP.cell + MOGPLEX_LOCKUP.gap} ${wordmarkY.toFixed(4)})`
    )
  );
  assert.ok(markup.includes(`height="${MOGPLEX_LOCKUP.height}"`));
  assert.ok(catBottom <= MOGPLEX_LOCKUP.height);
});

test("should keep the brandmark SVG file as the rendered lockup", () => {
  const file = readFileSync(
    path.join(root, "public/mogplex-brandmark.svg"),
    "utf8"
  );

  assert.equal(file, brandmarkSvg());
});

test("should ship the email logos at the sizes the renderer declares", () => {
  for (const logo of EMAIL_LOGOS) {
    assert.equal(
      pngSize(path.join(root, logo.file)),
      `${logo.width}x${logo.height}`,
      logo.file
    );
  }
});
