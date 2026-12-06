import { expect, test } from "@playwright/test";

/* Marketing header and footer follow the landing board, with the same set as
   the auth header: a sticky 64px bar on the 1280 column, the pixel-cat
   lockup, six 13px links in 32px pills, ghost Log in and a 32px Sign up
   pill, and a footer with the lockup and four sentence-case link columns. */

const NAV_LINKS = [
  "Platform",
  "Developers",
  "Pricing",
  "Docs",
  "Changelog",
  "GitHub",
] as const;

for (const theme of ["light", "dark"] as const) {
  test(`should keep the board header and footer on every marketing page in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );

    for (const path of ["/", "/pricing", "/terms"]) {
      await page.goto(path);
      const nav = page.getByRole("navigation", {
        name: "Primary navigation",
      });
      const navBox = await nav.boundingBox();
      expect(navBox?.height, path).toBe(64);
      expect(Math.round(navBox?.x ?? -1), path).toBe(80);
      expect(Math.round(navBox?.width ?? 0), path).toBe(1280);

      for (const name of NAV_LINKS) {
        const link = nav.getByRole("link", { name, exact: true });
        await expect(link, `${path} ${name}`).toHaveCSS("font-size", "13px");
        await expect(link, `${path} ${name}`).toHaveCSS("height", "32px");
      }
      await expect(nav.getByRole("link", { name: "Company" })).toHaveCount(0);
      await expect(
        nav.getByRole("link", { name: "Mogplex home" }).locator("svg:visible")
      ).toHaveCSS("height", "24px");
      for (const name of ["Log in", "Sign up"]) {
        await expect(
          nav.getByRole("link", { name, exact: true }),
          `${path} ${name}`
        ).toHaveCSS("height", "32px");
      }

      // The bar stays pinned while the page scrolls under it.
      await page.mouse.move(720, 600);
      await page.mouse.wheel(0, 1600);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);
      await expect.poll(async () => (await nav.boundingBox())?.y).toBe(0);

      const footer = page.getByRole("contentinfo");
      await expect(
        footer.getByRole("link", { name: "Mogplex home" }).locator("svg")
      ).toBeVisible();
      for (const heading of [
        "Platform",
        "Open source",
        "Developers",
        "Company",
      ])
        await expect(
          footer.getByRole("heading", { name: heading, exact: true }),
          `${path} ${heading}`
        ).toBeVisible();
    }
  });
}

test("should land in-page links below the sticky bar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#run");
  const top = await page
    .locator("#run")
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(64);
});

test("should open and close the menu on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(nav.locator(".mkt-brand-lockup")).toBeHidden();
  await expect(nav.locator(".mkt-brand-mark")).toBeVisible();
  await expect(nav.getByRole("link", { name: "Pricing" })).toBeHidden();
  await expect(nav.getByRole("link", { name: "Log in" })).toBeHidden();

  const toggle = page.getByRole("button", { name: "Open menu" });
  await expect(toggle).toHaveCSS("height", "32px");
  await toggle.click();
  const close = page.getByRole("button", { name: "Close menu" });
  await expect(close).toHaveAttribute("aria-expanded", "true");
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  for (const name of [...NAV_LINKS, "Log in"]) {
    await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");

  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  await expect(menu).toBeHidden();
});
