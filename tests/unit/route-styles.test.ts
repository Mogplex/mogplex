import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";

test("dashboard utilities compile independently of the public route exclusions", async () => {
  const compile = async (name: string) => {
    const file = new URL(`../../app/${name}`, import.meta.url);
    return postcss([tailwindcss()]).process(await readFile(file, "utf8"), {
      from: fileURLToPath(file),
    });
  };
  const [publicStyles, dashboardStyles] = await Promise.all([
    compile("globals.css"),
    compile("dashboard.css"),
  ]);
  // This app-only utility brings the Observe runs list back beside the run
  // dock from 1400px. Losing it hides the list whenever a run is open.
  const runsBesideDock = String.raw`min-\[1400px\]\:block`;
  assert.ok(
    dashboardStyles.css.includes(runsBesideDock),
    "Dashboard retains the runs-beside-dock utility"
  );
  assert.equal(publicStyles.css.includes(runsBesideDock), false);
  assert.ok(/\.app-shell\s*\{/.test(dashboardStyles.css));
  assert.equal(/\.app-shell\s*\{/.test(publicStyles.css), false);
});
