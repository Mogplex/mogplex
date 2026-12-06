import { expect, test } from "@playwright/test";

// MKT-HOME-26: with no stored choice, every marketing page follows the
// system colour scheme from the first paint, never flashing the other theme.
// The theme-color metas cover both schemes.

const PATHS = [
  "/",
  "/pricing",
  "/how-it-works",
  "/pricing/this-page-does-not-exist",
];

for (const scheme of ["light", "dark"] as const) {
  const other = scheme === "dark" ? "light" : "dark";

  test(`should follow a ${scheme} system scheme from the first paint`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    // Record every class the root carries while the page loads.
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { __rootClasses: seen });
      new MutationObserver(() => {
        seen.push(document.documentElement?.className ?? "");
      }).observe(document, {
        attributes: true,
        attributeFilter: ["class"],
        subtree: true,
      });
    });

    for (const path of PATHS) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${scheme}\\b`)
      );
      const seen = await page.evaluate(
        () => (window as unknown as { __rootClasses: string[] }).__rootClasses
      );
      for (const classes of seen) {
        expect(classes.split(/\s+/)).not.toContain(other);
      }
      await expect(page.locator(".mpx-landing")).toBeVisible();
      for (const media of ["light", "dark"]) {
        await expect(
          page.locator(
            `meta[name="theme-color"][media="(prefers-color-scheme: ${media})"]`
          )
        ).toHaveCount(1);
      }
    }
  });
}
