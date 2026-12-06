// Board kit.css `.toasts` placement outside Command Center, and the toast
// controls' hover outside the app shell (the fixture renders without it).
import { expect, test, type Page } from "@playwright/test";
import { loadStatusToastFixture } from "./helpers/status-toast-fixture";

/** The stack's outer card edges, and how much room the viewport leaves around them for the shadow. */
async function stackEdges(page: Page) {
  return page.evaluate(() => {
    const viewport = document.querySelector('[data-slot="toast-viewport"]')!;
    const cards = [...viewport.querySelectorAll("[data-variant]")].map((card) =>
      card.getBoundingClientRect()
    );
    const frame = viewport.getBoundingClientRect();
    const left = Math.min(...cards.map((card) => card.left));
    const right = Math.max(...cards.map((card) => card.right));
    const bottom = Math.max(...cards.map((card) => card.bottom));
    return {
      left: Math.round(left),
      right: Math.round(innerWidth - right),
      bottom: Math.round(innerHeight - bottom),
      width: Math.round(right - left),
      // A scroll container clips shadows at its padding box.
      shadowRoom: Math.round(
        Math.min(left - frame.left, frame.right - right, frame.bottom - bottom)
      ),
    };
  });
}

test("outside Control the stack sits 16px in and 40px up from the pane corner, 360px wide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loadStatusToastFixture(page, "dark");
  // Without the composer the toaster falls back to the board position.
  await page.locator("#control-composer").evaluate((node) => node.remove());
  await page
    .getByRole("button", { name: "Show statuses", exact: true })
    .click();
  await expect(page.locator("[data-variant]")).toHaveCount(4);
  // The desktop pane is inset 8px from the window.
  await expect
    .poll(() => stackEdges(page))
    .toMatchObject({ right: 24, bottom: 48, width: 360 });
  expect((await stackEdges(page)).shadowRoom).toBeGreaterThanOrEqual(8);
  const first = await page.locator("[data-variant]").first().boundingBox();
  expect(first?.height).toBeGreaterThanOrEqual(44);
});

test("outside Control a phone stack spans the width 12px in and 48px up", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadStatusToastFixture(page, "light");
  await page.locator("#control-composer").evaluate((node) => node.remove());
  await page
    .getByRole("button", { name: "Show statuses", exact: true })
    .click();
  await expect(page.locator("[data-variant]")).toHaveCount(4);
  await expect
    .poll(() => stackEdges(page))
    .toMatchObject({ left: 12, right: 12, bottom: 48 });
  expect((await stackEdges(page)).shadowRoom).toBeGreaterThanOrEqual(8);
});

test("outside the app shell the text action and dismiss still show a hover wash", async ({
  page,
}) => {
  await loadStatusToastFixture(page, "light");
  await page.getByRole("button", { name: "Show action", exact: true }).click();
  const toast = page.locator("[data-variant=info]");
  for (const control of [
    toast.getByRole("button", { name: "Undo", exact: true }),
    toast.getByRole("button", { name: "Dismiss notification" }),
  ]) {
    await control.hover();
    await expect
      .poll(() =>
        control.evaluate((element) => getComputedStyle(element).backgroundColor)
      )
      .not.toBe("rgba(0, 0, 0, 0)");
  }
});
