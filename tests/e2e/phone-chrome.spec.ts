// Shell chrome and sidebar from the design boards (kit.css `.chrome`, `.side`):
// - below 1024 the 56px chrome holds the menu, the page title and, when the
//   page sets one, its primary action in place of the avatar;
// - from 1024 up the action stays in the page head and the avatar returns;
// - Settings sits under the hairline right after the primary list, with only
//   the billing foot pinned to the bottom;
// - the primary navigation draws the board's glyphs;
// - with the avatar menu gone on a phone, Docs sits under Settings in the
//   nav sheet (desktop keeps it in the avatar menu).
import { expect, test, type Page } from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { fulfillJson } from "./helpers/automation-control-plane-fixtures";

async function openTeams(page: Page) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.goto(scopedPath("settings/teams"));
  await expect(
    page.getByRole("heading", { name: "Teams", exact: true })
  ).toBeAttached();
}

async function openConnections(page: Page) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.route(/\/api\/repos(?:\?.*)?$/, (route) => fulfillJson(route, []));
  await page.route(/\/api\/mcp-servers(?:\?.*)?$/, (route) =>
    fulfillJson(route, { servers: [] })
  );
  await page.goto(scopedPath("connections"));
  await expect(
    page.getByRole("heading", { name: "Connections", exact: true })
  ).toBeAttached();
}

test.describe("phone chrome", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("a page's primary action replaces the avatar at the right edge", async ({
    page,
  }) => {
    await openTeams(page);
    const chrome = page.locator(".app-chrome");
    await expect(chrome.locator(".app-chrome-title")).toHaveText("Teams");
    const action = chrome.getByRole("link", { name: "Create team" });
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box?.height).toBe(28);
    // 12px chrome padding on the right.
    expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(390 - 12);
    await expect(page.getByRole("button", { name: /^User menu/ })).toBeHidden();
    // The same action is not also shown in the page head.
    await expect(page.locator(".app-page-actions")).toBeHidden();

    await action.click();
    await expect(page).toHaveURL(/\/new\/team$/);
  });

  test("a page without an action shows only the menu and the title", async ({
    page,
  }) => {
    await openConnections(page);
    const chrome = page.locator(".app-chrome");
    await expect(chrome.locator(".app-chrome-title")).toHaveText("Connections");
    await expect(chrome.locator(".app-chrome-action")).toBeHidden();
    await expect(page.getByRole("button", { name: /^User menu/ })).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Open navigation" })
    ).toBeVisible();
  });

  test("the nav sheet links Docs under Settings, above the billing foot", async ({
    page,
  }) => {
    await openConnections(page);
    await page.getByRole("button", { name: "Open navigation" }).click();
    const sheet = page.locator(".app-nav-sheet");
    const docs = sheet.getByRole("link", { name: "Docs" });
    await expect(docs).toBeVisible();
    await expect(docs).toHaveAttribute("href", "https://docs.mogplex.com/");
    await expect(docs).toHaveAttribute("target", "_blank");
    await expect(docs.locator('[data-palette-icon="external"]')).toBeVisible();
    const settings = await sheet.getByTestId("app-nav-settings").boundingBox();
    const docsBox = await docs.boundingBox();
    // The billing link is hidden without a hosted plan; its foot is always there.
    const billing = await sheet.locator(".app-sidebar-foot").boundingBox();
    expect(docsBox!.y).toBeGreaterThan(settings!.y);
    expect(docsBox!.y).toBeLessThan(billing!.y);
  });
});

test.describe("desktop chrome and sidebar", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the action stays in the page head and the avatar shows", async ({
    page,
  }) => {
    await openTeams(page);
    await expect(page.locator(".app-chrome-action")).toBeHidden();
    await expect(
      page.getByRole("button", { name: /^User menu/ })
    ).toBeVisible();
    await expect(
      page
        .locator(".app-page-actions")
        .getByRole("link", { name: "Create team" })
    ).toBeVisible();
  });

  test("the scope switcher tile shows one initial", async ({ page }) => {
    await openTeams(page);
    const scope = page.getByRole("button", { name: /^Switch project/ });
    await expect(scope).toBeVisible();
    // Board `scope-avatar`: "A" for Acme, not "AC".
    await expect(scope.locator('[aria-hidden="true"]').first()).toHaveText(
      /^\S$/u
    );
  });

  test("Settings follows the primary list under the hairline, not the foot", async ({
    page,
  }) => {
    await openConnections(page);
    const last = await page.getByTestId("app-nav-connections").boundingBox();
    const settings = await page.getByTestId("app-nav-settings").boundingBox();
    if (!last || !settings) throw new Error("navigation not laid out");
    // 8px margin, 1px hairline, 8px margin between the two rows.
    expect(Math.round(settings.y - (last.y + last.height))).toBeLessThanOrEqual(
      20
    );
    const foot = await page.locator(".app-sidebar-foot").boundingBox();
    expect((foot?.y ?? 0) - (settings.y + settings.height)).toBeGreaterThan(
      200
    );
    // Desktop keeps Docs in the avatar menu, not the sidebar.
    await expect(page.getByTestId("app-nav-docs")).toBeHidden();
  });

  test("primary navigation draws the board glyphs", async ({ page }) => {
    await openConnections(page);
    const sidebar = page.getByTestId("app-sidebar");
    for (const id of [
      "control",
      "automations",
      "sandboxes",
      "delivery",
      "observe",
      "agents",
      "models",
      "connections",
      "settings",
    ]) {
      await expect(sidebar.locator(`[data-nav-icon="${id}"]`)).toHaveCSS(
        "width",
        "16px"
      );
    }
  });
});
