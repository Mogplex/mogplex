import { expect, test } from "@playwright/test";

// The landing's "Works with the tools you already run" band shows each
// product's own monochrome mark, filled in the label's colour, beside a text
// label. The earlier generic line glyphs (stroked, unfilled) fail here.
const EXPECTED = [
  ["Claude Code", "claude"],
  ["Codex", "openai"],
  ["GitHub", "github"],
  ["Slack", "slack"],
  ["Linear", "linear"],
  ["Vercel", "vercel"],
  ["AI Gateway", "vercel"],
  ["Neon", "neon"],
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const width of [1440, 390]) {
    test(`integration band shows real brand marks in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto("/");
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));

      const band = page.getByRole("region", { name: "Integrations" });
      const items = band.getByRole("listitem");
      await expect(items).toHaveCount(EXPECTED.length);

      for (const [index, [label, logo]] of EXPECTED.entries()) {
        const item = items.nth(index);
        await expect(item).toHaveText(label);
        const svg = item.locator("svg");
        await expect(svg).toHaveCount(1);
        await expect(svg).toHaveAttribute("aria-hidden", "true");
        await expect(svg).toHaveAttribute("data-logo", logo);

        const mark = await svg.evaluate((node) => {
          const path = node.querySelector("path");
          const svgStyle = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          return {
            pathLength: path?.getAttribute("d")?.length ?? 0,
            fill: getComputedStyle(path ?? node).fill,
            stroke: svgStyle.stroke,
            labelColor: getComputedStyle(node.parentElement ?? node).color,
            width: box.width,
            height: box.height,
          };
        });
        expect(mark.pathLength).toBeGreaterThan(20);
        expect(mark.fill).toBe(mark.labelColor);
        expect(mark.stroke).toBe("none");
        expect(mark.width).toBeGreaterThanOrEqual(18);
        expect(mark.width).toBeLessThanOrEqual(20);
        expect(mark.height).toBe(mark.width);
      }
    });
  }
}
