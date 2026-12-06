import { expect, test } from "@playwright/test";

/* The legal documents sit in the marketing shell: the landing header (with a
   way back home) and footer around the board's 624px prose column. */

const PAGES = [
  ["/terms", "Terms of Service"],
  ["/privacy", "Privacy Policy"],
  ["/conduct", "Code of Conduct"],
] as const;

const VIEWPORTS = [
  { width: 1440, prose: 624 },
  { width: 390, prose: 342 },
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const viewport of VIEWPORTS) {
    test(`should render legal pages in the marketing shell in ${theme} at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );

      for (const [path, title] of PAGES) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));

        const nav = page.getByRole("navigation", {
          name: "Primary navigation",
        });
        await expect(
          nav.getByRole("link", { name: "Mogplex home" }),
          path
        ).toBeVisible();
        await expect(page.locator("footer"), path).toBeVisible();

        const heading = page.getByRole("heading", { level: 1, name: title });
        await expect(heading).toHaveCSS("font-weight", "500");
        await expect(heading).not.toHaveCSS("font-family", /mono/i);

        const prose = page.locator(".legal-prose");
        const box = await prose.boundingBox();
        expect(Math.round(box?.width ?? 0), path).toBe(viewport.prose);
        const root = await page.locator(".mpx-landing").evaluate((el) => ({
          scroll: el.scrollWidth,
          client: el.clientWidth,
        }));
        expect(root.scroll, path).toBeLessThanOrEqual(root.client);
      }
    });
  }
}

test("should keep the marketing shell on a mistyped legal URL", async ({
  page,
}) => {
  for (const path of ["/terms/typo", "/privacy/typo", "/conduct/typo"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(
      page
        .getByRole("navigation", { name: "Primary navigation" })
        .getByRole("link", { name: "Mogplex home" }),
      path
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "This path is not in the foundry.",
      }),
      path
    ).toBeVisible();
  }
});
