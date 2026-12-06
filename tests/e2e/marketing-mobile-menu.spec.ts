import { expect, test, type Page } from "@playwright/test";

// The phone menu is a fixed overlay under the sticky header: opening it
// moves nothing on the page, it covers the viewport, it locks scroll, traps
// focus, closes on Escape (focus back on the toggle) and on a link tap, and
// under reduced motion it only fades. Its text never sits on the page's text:
// the ground is opaque before a link shows, and links leave before it fades.

const PHONE = { width: 390, height: 844 };

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(menu).toBeVisible();
  // Let the entrance transitions finish before measuring.
  await menu.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished)
    );
  });
  return menu;
}

type Frame = { ground: number; links: number };

/**
 * Pauses the menu's running transitions and steps them through time,
 * recording the overlay's opacity and the most opaque link at each step.
 */
async function sampleTransitions(page: Page) {
  return page.evaluate(() => {
    const menu = document.querySelector("#mobile-nav");
    if (!menu) return [];
    const items = Array.from(
      menu.querySelectorAll<HTMLElement>(
        ".mkt-menu-links > a, .mkt-menu-actions"
      )
    );
    const animations = menu.getAnimations({ subtree: true });
    for (const animation of animations) animation.pause();
    const frames: Frame[] = [];
    for (let time = 0; time <= 700; time += 5) {
      for (const animation of animations) animation.currentTime = time;
      frames.push({
        ground: Number(getComputedStyle(menu).opacity),
        links: Math.max(
          ...items.map((item) => Number(getComputedStyle(item).opacity))
        ),
      });
    }
    for (const animation of animations) animation.finish();
    return frames;
  });
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`marketing phone menu (${theme})`, () => {
    test.use({ viewport: PHONE });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.emulateMedia({ colorScheme: theme });
    });

    test("should open over the page without moving it", async ({ page }) => {
      await page.goto("/");
      const hero = page.getByRole("heading", { level: 1 });
      const before = await hero.boundingBox();
      const menu = await openMenu(page);

      expect(await hero.boundingBox()).toEqual(before);
      expect(await menu.boundingBox()).toEqual({
        x: 0,
        y: 0,
        width: PHONE.width,
        height: PHONE.height,
      });
      await expect(menu.getByRole("link", { name: "Sign up" })).toHaveClass(
        /is-primary/
      );
      await expect(
        page.getByRole("button", { name: "Close menu" })
      ).toHaveAttribute("aria-expanded", "true");
    });

    test("should lock scroll and trap focus while open", async ({ page }) => {
      await page.goto("/");
      const menu = await openMenu(page);
      await page.mouse.move(195, 600);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");

      const toggle = page.getByRole("button", { name: "Close menu" });
      await expect(menu.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(toggle).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(menu.getByRole("link", { name: "Log in" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(toggle).toBeFocused();
    });

    test("should close on Escape and hand focus back to the toggle", async ({
      page,
    }) => {
      await page.goto("/");
      const menu = await openMenu(page);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      const toggle = page.getByRole("button", { name: "Open menu" });
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await page.mouse.move(195, 600);
      await page.mouse.wheel(0, 600);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
    });

    test("should cover the page before any link shows, and clear links before the ground", async ({
      page,
    }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Open menu" }).click();
      const opening = await sampleTransitions(page);
      expect(opening.some((frame) => frame.links > 0.5)).toBe(true);
      for (const frame of opening) {
        if (frame.links > 0.01) expect(frame.ground).toBeGreaterThan(0.99);
      }

      await page.getByRole("button", { name: "Close menu" }).click();
      const closing = await sampleTransitions(page);
      expect(closing.some((frame) => frame.ground < 0.5)).toBe(true);
      for (const frame of closing) {
        if (frame.ground < 0.99) expect(frame.links).toBeLessThan(0.01);
      }
    });

    test("should hide the header's Sign up while the menu shows its own", async ({
      page,
    }) => {
      await page.goto("/");
      const headerSignUp = page
        .getByRole("banner")
        .getByRole("link", { name: "Sign up" });
      await expect(headerSignUp).toBeVisible();
      const menu = await openMenu(page);
      await expect(headerSignUp).toBeHidden();
      await expect(menu.getByRole("link", { name: "Sign up" })).toBeVisible();
      await page.getByRole("button", { name: "Close menu" }).click();
      await expect(headerSignUp).toBeVisible();
    });

    test("should ring the toggle after a keyboard close but not after a tap", async ({
      page,
    }) => {
      await page.goto("/");
      await openMenu(page);
      await page.getByRole("button", { name: "Close menu" }).click();
      const toggle = page.getByRole("button", { name: "Open menu" });
      await expect(toggle).toBeFocused();
      expect(await toggle.evaluate((el) => el.matches(":focus-visible"))).toBe(
        false
      );

      await openMenu(page);
      await page.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      expect(await toggle.evaluate((el) => el.matches(":focus-visible"))).toBe(
        true
      );
    });

    test("should close before a tapped link navigates", async ({ page }) => {
      await page.goto("/");
      const menu = await openMenu(page);
      await menu.getByRole("link", { name: "Pricing", exact: true }).click();
      await expect(page).toHaveURL(/\/pricing$/);
      await expect(menu).toBeHidden();
    });
  });
}

test("should only fade the menu under reduced motion", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  const links = menu.locator(".mkt-menu-links > a, .mkt-menu-actions");
  for (const item of await links.all()) {
    const style = await item.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        transform: computed.transform,
        property: computed.transitionProperty,
      };
    });
    expect(style.transform).toBe("none");
    expect(style.property).not.toContain("transform");
  }
});
