import { expect, test } from "@playwright/test";

/* The landing names AI Gateway among the keys a run can route through (the
   "Bring your own keys" fact, from the board) and never OpenRouter. */

for (const theme of ["light", "dark"] as const) {
  for (const width of [1440, 390]) {
    test(`homepage AI Gateway branding in ${theme} mode at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.goto("/");
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));

      const keys = page.locator(".lb-feature").filter({
        has: page.getByRole("heading", { name: "Bring your own keys" }),
      });
      await keys.scrollIntoViewIfNeeded();
      await expect(keys).toContainText("Anthropic, OpenAI, or AI Gateway key");
      const box = await keys.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);

      const proof = page.getByRole("region", { name: "Integrations" });
      await expect(proof).toContainText("AI Gateway");
      await expect(page.locator("main")).not.toContainText(/openrouter/i);
      await expect(page.locator('a[href*="openrouter"]')).toHaveCount(0);
    });
  }
}
