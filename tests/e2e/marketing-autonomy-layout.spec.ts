import { expect, test } from "@playwright/test";
import { textContrast } from "./helpers/text-contrast";

/* "Autonomy is a dial" and the closing call to action follow the board: a
   two-column head, the 1280x424 run trace with the selected call in the
   foreground, three facts, and a closing head with two pills. The cards
   kept from the previous landing (HOME-12) stay readable and claim only
   what the product enforces. */

const FACTS = [
  "Isolated cloud sandboxes",
  "Bring your own keys",
  "Built for teams",
] as const;

for (const theme of ["light", "dark"] as const) {
  test.describe(`landing autonomy and start (${theme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.emulateMedia({ colorScheme: theme });
    });

    test("should draw the trace frame, facts and closing call to action", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");

      const heading = page.getByRole("heading", {
        level: 2,
        name: "Autonomy is a dial. You set it per pipeline.",
      });
      await expect(heading).toHaveCSS("font-size", "48px");
      expect((await heading.boundingBox())?.x).toBe(80);

      const frame = page.getByTestId("landing-trace-frame");
      const frameBox = await frame.boundingBox();
      expect(frameBox?.x).toBe(80);
      expect(frameBox?.width).toBe(1280);
      await expect(frame.locator(".lb-view")).toHaveCSS("height", "424px");
      const selected = frame.locator(".lb-wf-row[data-selected]");
      await expect(selected).toContainText("run_command");
      await expect(selected.locator(".lb-track i")).toHaveCSS(
        "background-color",
        theme === "light" ? "rgb(18, 24, 38)" : "rgb(247, 248, 248)"
      );
      await expect(frame.getByText("Tests  212 passed (212)")).toBeVisible();

      const facts = page.locator(".lb-feature");
      await expect(facts).toHaveCount(3);
      for (const [index, title] of FACTS.entries()) {
        await expect(
          facts.nth(index).getByRole("heading", { level: 3, name: title })
        ).toHaveCSS("font-size", "15px");
      }

      const kept = page.locator(".lb-kept .lb-card");
      await expect(kept).toHaveCount(3);
      for (const text of await kept.locator("h3, p, dt, dd, li").all()) {
        expect(
          await textContrast(text),
          (await text.textContent()) ?? undefined
        ).toBeGreaterThanOrEqual(4.5);
      }

      const start = page.locator("#start");
      await expect(
        start.getByRole("heading", {
          level: 2,
          name: "Read it before you run it.",
        })
      ).toHaveCSS("font-size", "48px");
      for (const name of ["Start now", "Read the code"]) {
        await expect(start.getByRole("link", { name, exact: true })).toHaveCSS(
          "height",
          "40px"
        );
      }
      await expect(start.locator(".lb-facts > div")).toHaveCount(4);

      // Claims the product does not back stay off the page.
      const main = page.locator("main");
      for (const claim of [
        /fresh microVM/i,
        /share nothing/i,
        /\begress/i,
        /budget/i,
        /30 MIN/,
        /compute only/,
      ]) {
        await expect(main.getByText(claim)).toHaveCount(0);
      }
    });

    test("should keep the trace readable on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      const frame = page.getByTestId("landing-trace-frame");
      await expect(frame.locator(".lb-detail")).toBeHidden();
      const span = frame
        .locator(".lb-wf-row")
        .getByText("run_command", { exact: true });
      await expect(span).toBeVisible();
      await expect(span).toHaveCSS("font-size", "13px");
      expect((await frame.boundingBox())?.width).toBe(342);
      // The toolbar keeps the run's status and drops duration and spend.
      const chips = frame.locator(".lb-toolbar .lb-chip");
      await expect(chips.filter({ hasText: "Completed" })).toBeVisible();
      await expect(chips.filter({ hasText: "4m 12s" })).toBeHidden();
      await expect(chips.filter({ hasText: "$2.18" })).toBeHidden();
      const root = await page.locator(".mpx-landing").evaluate((el) => ({
        scroll: el.scrollWidth,
        client: el.clientWidth,
      }));
      expect(root.scroll).toBeLessThanOrEqual(root.client);
    });

    test("should keep the start facts on one phone column inside the page", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await page.evaluate(() => document.fonts.ready);
      // One line each in the real face, on a full-width phone row.
      for (const dd of await page.locator(".lb-facts dd").all()) {
        const box = await dd.boundingBox();
        expect(box?.width).toBe(342);
        expect(box?.height).toBeLessThan(24);
      }
      // Stand in for a wide fallback face (CI's Linux fallback is wider than
      // Inter): the URL facts must wrap instead of widening the page.
      await page.addStyleTag({
        content:
          ".lb-facts dd { font-family: monospace !important; letter-spacing: 0.6em !important; }",
      });
      for (const dd of await page.locator(".lb-facts dd").all()) {
        const fits = await dd.evaluate(
          (el) => el.scrollWidth <= el.clientWidth
        );
        expect(fits).toBe(true);
      }
      const root = await page.locator(".mpx-landing").evaluate((el) => ({
        scroll: el.scrollWidth,
        client: el.clientWidth,
      }));
      expect(root.scroll).toBeLessThanOrEqual(root.client);
    });
  });
}
