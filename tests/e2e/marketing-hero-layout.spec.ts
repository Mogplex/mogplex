import { expect, test } from "@playwright/test";

/* The landing hero follows the board: a left-aligned two-line 64px
   headline, the lead with its bold close, two 40px pills, the full-width
   Control frame drawn in the page's own theme, and the proof band. On a
   phone the frame keeps the thread at its real 13px size. */

const THEMES = ["light", "dark"] as const;

for (const theme of THEMES) {
  test.describe(`landing hero (${theme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.emulateMedia({ colorScheme: theme });
    });

    test("should draw the board hero and Control frame at desktop width", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      const hero = page.getByTestId("landing-hero");
      const heading = hero.getByRole("heading", { level: 1 });
      await expect(heading).toHaveText(
        "The open-source agent foundry for software that ships"
      );
      await expect(heading).toHaveCSS("font-size", "64px");
      await expect(heading).toHaveCSS("font-weight", "500");
      const headingBox = await heading.boundingBox();
      expect(headingBox?.x).toBe(80);

      await expect(
        hero.locator("b", { hasText: "Your gates decide what ships." })
      ).toBeVisible();
      await expect(
        hero.getByRole("link", { name: /Incremental PR review/ })
      ).toBeVisible();
      for (const name of ["Start now", "Read the code"]) {
        await expect(hero.getByRole("link", { name, exact: true })).toHaveCSS(
          "height",
          "40px"
        );
      }

      const frame = page.getByTestId("landing-control-frame");
      const frameBox = await frame.boundingBox();
      expect(frameBox?.x).toBe(80);
      expect(frameBox?.width).toBe(1280);
      for (const text of [
        "Rate limit public API",
        "plan_mission",
        "RUN 4821",
        "Security review",
        "Open PR",
      ]) {
        await expect(
          frame.getByText(text, { exact: true }).first()
        ).toBeVisible();
      }

      // The frame shows spend, never a budget the product cannot set.
      await expect(frame.getByText(/budget/i)).toHaveCount(0);
      await expect(frame.getByText("$2.18", { exact: true })).toBeVisible();

      // The frame is drawn in the page's theme: its main pane is white in
      // light and the dark panel in dark, never a dark mock on a light page.
      const mainBg = await frame
        .locator(".lb-main")
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(mainBg).toBe(
        theme === "light" ? "rgb(255, 255, 255)" : "rgb(15, 16, 17)"
      );

      const proof = page.getByRole("region", { name: "Integrations" });
      await expect(proof).toContainText("Works with the tools");
      await expect(proof.getByRole("listitem")).toHaveCount(8);
      await expect(proof.locator(".lb-col")).toHaveCSS("height", "112px");
      await expect(page.locator(".mpx-hero-stamps")).toHaveCount(0);
    });

    test("should keep the Control thread readable on a phone", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      const frame = page.getByTestId("landing-control-frame");
      await expect(frame.locator(".lb-sidebar")).toBeHidden();
      await expect(frame.locator(".lb-side-panel")).toBeHidden();
      const message = frame.getByText(/Add rate limiting to the public API/);
      await expect(message).toBeVisible();
      await expect(message).toHaveCSS("font-size", "13px");
      const frameBox = await frame.boundingBox();
      expect(frameBox?.width).toBe(342);
      await expect(
        page.getByTestId("landing-hero").getByRole("heading", { level: 1 })
      ).toHaveCSS("font-size", "40px");
      await expect(
        page.getByRole("region", { name: "Integrations" }).getByRole("listitem")
      ).toHaveCount(8);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow).toBe(0);
    });
  });
}
