import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"] as const) {
  for (const width of [1920, 1440, 768, 390, 320]) {
    test(`harness surface follows the card container in ${theme} at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 1100 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.goto("/#harnesses");
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));

      const surface = page.locator(".mpx-harness-inner");
      // The kept harness card sits on the same column as the board sections.
      const neighbor = page.locator("#start .lb-col");
      const bounds = (await surface.boundingBox())!;
      const reference = (await neighbor.boundingBox())!;
      expect(Math.abs(bounds.x - reference.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.width - reference.width)).toBeLessThanOrEqual(1);
      expect(bounds.x).toBeGreaterThan(0);
      expect(bounds.x + bounds.width).toBeLessThan(width);

      expect(
        parseFloat(
          await surface.evaluate(
            (element) => getComputedStyle(element).borderTopLeftRadius
          )
        )
      ).toBeGreaterThan(0);
      await expect(page.locator(".mpx-harnesses")).not.toContainText(
        /same meter|same sandboxes/
      );
      await expect(page.locator(".mpx-harnesses")).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: testInfo.outputPath("harness-container.png"),
      });
      for (const tab of await page.getByRole("tab").all()) {
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        const panel = page.getByRole("tabpanel");
        await expect(panel).toBeVisible();
        // The panel shows real automation agent-node settings; there is no
        // mogplex.yaml, per-run sandbox or telemetry switch to configure.
        await expect(panel).toContainText("PIPELINE SETTINGS");
        for (const claim of [
          /mogplex\.yaml/i,
          /per-run/,
          /telemetry/i,
          /vault:\/\//,
        ]) {
          await expect(panel).not.toContainText(claim);
        }
        expect(
          await panel.evaluate(
            (element) => element.scrollWidth - element.clientWidth
          ),
          "panel content fits without being clipped at the card edge"
        ).toBeLessThanOrEqual(1);
      }
    });
  }
}
