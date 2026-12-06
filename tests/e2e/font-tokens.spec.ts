// The font tokens resolve at :root. --font-sans and --font-mono
// (app/tailwind-theme.css) read next/font's --font-inter/--font-geist-mono;
// with those defined only on <body>, both tokens computed to nothing at :root
// and every `font-family: var(--font-mono)` (status bar, kit meta, code
// labels) fell back to Inter.
import { expect, test } from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";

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
    };
  });
  expect(tokens.mono).not.toBe("");
  expect(tokens.sans).not.toBe("");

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
