import { expect, test } from "@playwright/test";

import {
  LEGAL_ROUTE_PATHS,
  MARKETING_ROUTE_PATHS,
} from "../../lib/marketing-routes";

/* D1: marketing carries no orange anywhere and sets in the board's type
   (Inter at weight 500 for headings, Geist Mono for mono). Each page is
   scanned element by element, so a stray accent colour on any text, fill,
   border, outline, shadow, gradient, underline or SVG stroke turns this red. */

const PATHS = [
  "/",
  ...MARKETING_ROUTE_PATHS,
  ...LEGAL_ROUTE_PATHS,
  "/pricing/does-not-exist",
  "/terms/does-not-exist",
];

for (const theme of ["light", "dark"] as const) {
  for (const width of [1440, 390]) {
    test(`should render marketing without orange in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );

      for (const path of PATHS) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));
        const root = page.locator(".mpx-landing");
        await expect(root).toBeVisible();

        const orange = await root.evaluate((landing) => {
          const props = [
            "color",
            "backgroundColor",
            "borderTopColor",
            "borderRightColor",
            "borderBottomColor",
            "borderLeftColor",
            "outlineColor",
            "fill",
            "stroke",
            "stopColor",
            "boxShadow",
            "backgroundImage",
            "textDecorationColor",
          ] as const;
          // Every colour in a computed value, as 0..1 channels: rgb()/rgba()
          // and the color(srgb ...) form Chromium uses for color-mix().
          const channels = (value: string) => {
            const colors: number[][] = [];
            for (const m of value.matchAll(
              /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/g
            ))
              colors.push(m.slice(1, 4).map((n) => Number(n) / 255));
            for (const m of value.matchAll(
              /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/g
            ))
              colors.push(m.slice(1, 4).map(Number));
            return colors;
          };
          const isOrange = (value: string) =>
            channels(value).some(([r, g, b]) => {
              const max = Math.max(r, g, b);
              const min = Math.min(r, g, b);
              if (max - min < 0.35 || max !== r) return false;
              // Hue between 10 and 33 degrees: the brand orange family
              // (#ff4b00, #fb923c, #ff7a43), not status amber (~38) or red.
              const hue = (60 * (g - b)) / (max - min);
              return hue >= 10 && hue <= 33;
            });
          const hits: string[] = [];
          for (const element of [landing, ...landing.querySelectorAll("*")]) {
            const style = getComputedStyle(element);
            for (const prop of props) {
              const value = style[prop];
              if (isOrange(value))
                hits.push(
                  `${element.tagName}.${element.className} ${prop} ${value}`
                );
            }
          }
          return hits.slice(0, 5);
        });
        expect(orange, path).toEqual([]);

        const heading = page.locator("h1").first();
        await expect(heading).toHaveCSS("font-weight", "500");
        expect(
          await heading.evaluate(
            (element) => getComputedStyle(element).fontFamily
          )
        ).toMatch(/inter/i);
        expect(
          await heading.evaluate(
            (element) => getComputedStyle(element).fontFamily
          )
        ).not.toMatch(/tight/i);
      }
    });
  }
}
