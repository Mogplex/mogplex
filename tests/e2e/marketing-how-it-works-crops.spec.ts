import { expect, test, type Locator } from "@playwright/test";

// /how-it-works pairs each stage with a crop of the app (MKT-SUB-04), in the
// landing's crop pattern. The crops and the copy around them claim only what
// the product does.
const STAGE_CROPS = [
  ["event", "CI failure"],
  ["pipeline", "Harness"],
  ["sandbox", "fix/flaky-checkout"],
  ["agent", "run_command"],
  ["gates", "Required review"],
  ["trace", "Started by"],
] as const;

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no box");
  return box;
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`how it works crops (${theme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    });

    test("should set each stage beside its app crop on desktop", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/how-it-works");
      for (const [id, text] of STAGE_CROPS) {
        const stage = page.locator(`#run-${id}`);
        const crop = stage.getByTestId(`stage-crop-${id}`);
        await expect(crop).toBeVisible();
        await expect(crop).toHaveAttribute("aria-hidden", "true");
        await expect(crop).toContainText(text);
        const box = await boxOf(crop);
        const control = await boxOf(stage.locator(".stage-control"));
        expect(box.width).toBe(520);
        expect(box.height).toBe(284);
        expect(Math.round(box.x + box.width)).toBe(1360);
        expect(box.x).toBeGreaterThan(control.x + control.width);
      }
    });

    test("should stack each crop under its stage text on a phone", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/how-it-works");
      for (const [id] of STAGE_CROPS) {
        const stage = page.locator(`#run-${id}`);
        const crop = await boxOf(stage.getByTestId(`stage-crop-${id}`));
        const control = await boxOf(stage.locator(".stage-control"));
        const heading = await boxOf(stage.locator("h2"));
        expect(crop.x).toBe(heading.x);
        expect(crop.y).toBeGreaterThanOrEqual(control.y + control.height);
      }
      const root = await page.locator(".mpx-landing").evaluate((el) => ({
        scroll: el.scrollWidth,
        client: el.clientWidth,
      }));
      expect(root.scroll).toBeLessThanOrEqual(root.client);
    });

    test("should not claim a sandbox per run or a deploy trace", async ({
      page,
    }) => {
      await page.goto("/how-it-works");
      const main = page.locator("main");
      for (const claim of [
        /Each run has its own sandbox/,
        /fresh, isolated microVM/,
        /deployed change/,
        /who approved it/,
      ]) {
        await expect(main.getByText(claim)).toHaveCount(0);
      }
      await expect(
        page.locator('meta[name="description"]')
      ).not.toHaveAttribute("content", /per-run sandbox/);
    });
  });
}
