// D1 (2026-12-05): no orange anywhere in the app. The primary is the inverted
// pill, the focus ring and text selection are neutral, and keyboard focus on a
// kit button draws a visible 2px ring.
import { expect, test, type Page } from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";

type Theme = "light" | "dark";

const PRIMARY: Record<Theme, string> = {
  light: "rgb(18, 24, 38)",
  dark: "rgb(229, 229, 230)",
};
const RING: Record<Theme, string> = {
  light: "rgb(18, 24, 38)",
  dark: "rgb(247, 248, 248)",
};

async function openAccountSettings(page: Page, theme: Theme) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.addInitScript(
    (stored) => localStorage.setItem("theme", stored),
    theme
  );
  await page.emulateMedia({ colorScheme: theme });
  await page.route(/\/api\/settings(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { default_model: null, theme } })
  );
  await page.goto(scopedPath("settings"));
  await expect(page.locator("html")).toHaveClass(new RegExp(theme));
}

function readToken(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: primary, ring and selection are neutral and keyboard focus is visible`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAccountSettings(page, theme);

    expect(await readToken(page, "--primary")).toBe(PRIMARY[theme]);
    expect(await readToken(page, "--ring")).toBe(RING[theme]);
    expect(await readToken(page, "--brand-accent")).toBe(
      await page.evaluate(() => getComputedStyle(document.body).color)
    );

    const selection = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.backgroundColor =
        "color-mix(in lch, var(--foreground), transparent 80%)";
      document.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        actual: getComputedStyle(document.body, "::selection").backgroundColor,
        expected,
      };
    });
    // text-1 at 20%: an alpha of the neutral ink, never a hue.
    expect(selection.actual).toBe(selection.expected);

    const signOut = page.getByRole("button", { name: "Sign out" }).last();
    await signOut.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(signOut).toBeFocused();
    const outline = await signOut.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        style: style.outlineStyle,
        width: style.outlineWidth,
        color: style.outlineColor,
      };
    });
    expect(outline).toEqual({
      style: "solid",
      width: "2px",
      color: RING[theme],
    });
  });
}

test("public pages read the neutral primary, not orange", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/terms");
  const heading = page.getByRole("heading", { level: 1 }).first();
  await expect(heading).toBeVisible();
  const color = await heading.evaluate(
    (element) => getComputedStyle(element).color
  );
  expect(color).toBe(PRIMARY.light);
});
