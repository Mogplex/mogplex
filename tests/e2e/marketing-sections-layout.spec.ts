import { expect, test } from "@playwright/test";

/* The landing's platform and maintenance sections follow the board: a
   two-column head with a 48px H2, then three cards on the 1280 column, each
   cropping a slice of the app above a 15px title. */

const SECTIONS = [
  {
    heading: "One control surface for every repository",
    cards: [
      "Parallel worktrees",
      "Cost on every run",
      "Your gates decide what ships",
    ],
    crop: "feat/rate-limit",
  },
  {
    heading: "Shipping is half the job",
    cards: [
      "Review on every pull request",
      "Automations on a trigger",
      "Ask in Slack",
    ],
    crop: "Dependabot review",
  },
] as const;

const PANEL = {
  light: "rgb(249, 250, 251)",
  dark: "rgb(15, 16, 17)",
} as const;

for (const theme of ["light", "dark"] as const) {
  test.describe(`landing sections (${theme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.emulateMedia({ colorScheme: theme });
    });

    test("should lay out each section as a two-column head over three cropped cards", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: /Command every project/ })
      ).toHaveCount(0);

      for (const section of SECTIONS) {
        const heading = page.getByRole("heading", {
          level: 2,
          name: section.heading,
        });
        await expect(heading).toHaveCSS("font-size", "48px");
        await expect(heading).toHaveCSS("font-weight", "500");
        const headingBox = await heading.boundingBox();
        expect(headingBox?.x, section.heading).toBe(80);

        const region = page.locator("section", { has: heading });
        const body = region.locator(".lb-section-head .lb-body");
        expect((await body.boundingBox())?.x, section.heading).toBe(744);

        await expect(region.getByText(section.crop).first()).toBeVisible();
        // These sections claim only what the product does: no user-set spend
        // caps, egress allowlists, run-scoped secrets or fixed fan-out counts.
        for (const claim of [
          /budget/i,
          /\begress/i,
          /Ten tasks/,
          /Scoped to this run/,
        ]) {
          await expect(region.getByText(claim), section.heading).toHaveCount(0);
        }
        const cards = region.locator("article");
        await expect(cards).toHaveCount(3);
        for (const [index, title] of section.cards.entries()) {
          const card = cards.nth(index);
          await expect(
            card.getByRole("heading", { level: 3, name: title })
          ).toHaveCSS("font-size", "15px");
          const box = await card.boundingBox();
          expect(box?.x, title).toBe(80 + index * (416 + 16));
          expect(box?.width, title).toBe(416);
          expect(box?.height ?? 0, title).toBeGreaterThanOrEqual(435);
          expect(
            await card.evaluate((el) => getComputedStyle(el).backgroundColor),
            title
          ).toBe(PANEL[theme]);
        }
      }
    });

    test("should stack the cards in one column on a phone", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      for (const section of SECTIONS) {
        const region = page.locator("section", {
          has: page.getByRole("heading", { level: 2, name: section.heading }),
        });
        for (const card of await region.locator("article").all()) {
          const box = await card.boundingBox();
          expect(box?.x).toBe(24);
          expect(box?.width).toBe(342);
        }
      }
      const root = await page.locator(".mpx-landing").evaluate((el) => ({
        scroll: el.scrollWidth,
        client: el.clientWidth,
      }));
      expect(root.scroll).toBeLessThanOrEqual(root.client);
    });
  });
}
