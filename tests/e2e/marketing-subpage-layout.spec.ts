import { expect, test } from "@playwright/test";

import { MARKETING_ROUTE_PATHS } from "../../lib/marketing-routes";

/* Marketing subpages follow the landing board: a 1280px column, 64/500
   headlines (48 below 1024px), no mono sheet annotations, and the board's
   closing call to action with both pills. */

const VIEWPORTS = [
  { width: 1440, gutter: 80, h1: "64px" },
  { width: 390, gutter: 24, h1: "48px" },
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const viewport of VIEWPORTS) {
    test(`should lay subpages on the board column in ${theme} at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );

      for (const path of MARKETING_ROUTE_PATHS) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));

        const heading = page.locator("h1.sub-title");
        await expect(heading, path).toHaveCSS("font-size", viewport.h1);
        await expect(heading, path).toHaveCSS("font-weight", "500");
        const headingBox = await heading.boundingBox();
        expect(Math.round(headingBox?.x ?? -1), path).toBe(viewport.gutter);

        await expect(
          page.locator(".hero-annot, .annot-rule, .faq-idx, .grad, .node"),
          path
        ).toHaveCount(0);

        const close = page.getByRole("region", { name: "Get started" });
        await expect(
          close.getByRole("link", { name: "Start now" })
        ).toBeVisible();
        await expect(
          close.getByRole("link", { name: "Read the code" })
        ).toBeVisible();
        // The hairline above the closing section runs edge to edge.
        const closeBox = await close.boundingBox();
        expect(Math.round(closeBox?.width ?? 0), path).toBe(viewport.width);

        // The board root clips horizontally, so measure overflow there: the
        // document never sees what the root cuts off.
        const root = await page.locator(".mpx-landing").evaluate((el) => ({
          scroll: el.scrollWidth,
          client: el.clientWidth,
        }));
        expect(root.scroll, path).toBeLessThanOrEqual(root.client);
      }
    });
  }
}
