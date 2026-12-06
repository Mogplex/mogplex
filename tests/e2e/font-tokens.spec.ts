// The font tokens resolve at :root. --font-sans and --font-mono
// (app/tailwind-theme.css) read next/font's --font-inter/--font-geist-mono;
// with those defined only on <body>, both tokens computed to nothing at :root
// and every `font-family: var(--font-mono)` (status bar, kit meta, code
// labels) fell back to Inter.
import { expect, test } from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { setupPatchEditor } from "./helpers/flows-assistant-patch-fixtures";

test("should resolve the font tokens at the root and set kit mono text in Geist Mono", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.goto(scopedPath("settings"));
  await expect(page.locator(".app-statusbar")).toBeVisible();

  const tokens = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      mono: root.getPropertyValue("--font-mono").trim(),
      sans: root.getPropertyValue("--font-sans").trim(),
      // Set by the next/font classes; empty unless they sit on <html>.
      geistMono: root.getPropertyValue("--font-geist-mono").trim(),
      inter: root.getPropertyValue("--font-inter").trim(),
    };
  });
  expect(tokens.mono).not.toBe("");
  expect(tokens.sans).not.toBe("");
  expect(tokens.geistMono).not.toBe("");
  expect(tokens.inter).not.toBe("");

  // The status bar is a kit surface set in var(--font-mono).
  const statusFont = await page
    .locator(".app-statusbar")
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(statusFont).toMatch(/geist ?mono/iu);
  expect(statusFont).toMatch(/monospace/u);

  // Body copy stays Inter.
  const bodyFont = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily
  );
  expect(bodyFont).toMatch(/inter/iu);
  expect(bodyFont).not.toMatch(/geist ?mono/iu);
});

test("should keep the automation editor in Inter now that the mono token resolves", async ({
  page,
}) => {
  await setupPatchEditor(page, "dark");
  if (!page.url().includes("/automations/flow-1"))
    await page.goto(scopedPath("automations/flow-1"));
  const card = page.locator(".flows-node-card").first();
  await expect(card).toBeVisible();

  // Per the board only the contract line is mono; the pane, kickers, type
  // chips, footer and edge labels used to read var(--font-mono) by mistake.
  const fonts = await page.evaluate(() => {
    // Type chips (runs tab) and edge labels are not on this canvas; mount one
    // of each in the pane so their rules are measured too.
    const pane = document.querySelector(".flows-pane");
    for (const className of ["flows-node-chip", "flows-edge-label"]) {
      const probe = document.createElement("span");
      probe.className = className;
      probe.textContent = "Agent";
      pane?.append(probe);
    }
    return [
      ".flows-pane",
      ".flows-node-kicker",
      ".flows-node-footer",
      ".flows-node-chip",
      ".flows-edge-label",
    ].map((selector) => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element).fontFamily : selector;
    });
  });
  for (const font of fonts) expect(font).toMatch(/inter/iu);
});
