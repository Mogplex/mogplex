import { expect, test } from "@playwright/test";
import {
  normalizeCssColors,
  setupWorkflowsPage,
} from "./helpers/flows-pane-theme-fixtures";

// The browser chrome takes the signed-in app's colour: each theme-color meta
// must equal the app shell's computed --background in that theme.
for (const theme of ["light", "dark"] as const) {
  test(`should match the ${theme} theme-color meta to the app shell background`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await setupWorkflowsPage(page, theme);
    await page.goto("/alex/automations");
    await expect(page.locator(".app-shell")).toBeVisible();

    const meta = await page
      .locator(
        `meta[name="theme-color"][media="(prefers-color-scheme: ${theme})"]`
      )
      .getAttribute("content");
    const shellBackground = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--background")
        .trim()
    );
    expect(meta).not.toBeNull();
    const [metaColor, shellColor] = await normalizeCssColors(page, [
      meta ?? "",
      shellBackground,
    ]);
    expect(metaColor).toBe(shellColor);
  });
}
