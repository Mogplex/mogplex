import { expect, test } from "@playwright/test";

// Primary pills carry the app's minimal button shadow (--shadow-btn) and
// nothing heavier; every other marketing button stays flat. #444 removed an
// orange glow from these buttons; a glow or any larger shadow fails here.
const MINIMAL_SHADOW =
  "rgba(0, 0, 0, 0.08) 0px 0px 1px 0px, rgba(0, 0, 0, 0.07) 0px 1px 1px 0px, " +
  "rgba(0, 0, 0, 0.04) 0px 3px 2px 0px, rgba(0, 0, 0, 0.01) 0px 5px 2px 0px";

const PATHS = [
  "/",
  "/pricing",
  "/how-it-works",
  "/pricing/this-page-does-not-exist",
];

for (const theme of ["light", "dark"] as const) {
  for (const width of [1440, 390]) {
    test(`marketing primary buttons carry only the minimal shadow in ${theme} at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );

      for (const path of PATHS) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));
        const rejectCookies = page.getByRole("button", {
          name: "Reject All",
          exact: true,
        });
        if (await rejectCookies.isVisible()) await rejectCookies.click();
        const primaries = page.locator(".mpx-button.is-primary:visible");
        const others = page.locator(".mpx-button:not(.is-primary):visible");
        await expect(primaries.first()).toBeVisible();
        await page.screenshot({
          path: testInfo.outputPath(
            `${path.replaceAll("/", "") || "home"}.png`
          ),
        });
        for (const button of await primaries.all()) {
          await expect(button).toHaveCSS("box-shadow", MINIMAL_SHADOW);
        }
        for (const button of await others.all()) {
          await expect(button).toHaveCSS("box-shadow", "none");
        }

        // Exercise each shared button variant through focus, hover and press.
        if (path === "/") {
          expect(await others.count()).toBeGreaterThan(0);
          for (const [selector, shadow] of [
            [".mkt-nav > .mpx-button.is-primary", MINIMAL_SHADOW],
            [".mkt-nav > .mpx-button.is-ghost", "none"],
            ["[data-testid='landing-primary-cta']", MINIMAL_SHADOW],
            [".lb-cta .mpx-button.is-primary", MINIMAL_SHADOW],
            [".lb-cta .mpx-button:not(.is-primary)", "none"],
          ] as const) {
            const button = page.locator(selector);
            if (!(await button.isVisible())) continue;
            await page.keyboard.press("Tab");
            await button.focus();
            await expect(button).toBeFocused();
            await expect(button).toHaveCSS("box-shadow", shadow);
            await expect(button).toHaveCSS("outline-style", "solid");
            await expect(button).toHaveCSS("outline-width", "2px");

            await button.hover();
            await expect(button).toHaveCSS("box-shadow", shadow);
            await page.mouse.down();
            try {
              expect(
                await button.evaluate((element) => element.matches(":active"))
              ).toBe(true);
              await expect(button).toHaveCSS("box-shadow", shadow);
            } finally {
              // Release outside the link so the pressed-state check does not navigate.
              await page.mouse.move(0, 0);
              await page.mouse.up();
            }
          }
        }
      }
    });
  }
}
