// Board kit and system-states loading: skeleton bars are 9px with 3px stripes
// and 2px corners, the status ring is 14px; the route loading state is a
// title bar, a line, stat tiles and table rows; the inline banner is a 40px
// strip on the bad tint with a status icon, a bold lead and an xs Retry.
import { expect, test, type Page } from "@playwright/test";
import { fulfillJson, mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";

async function px(page: Page, selector: string, property: string) {
  return page
    .locator(selector)
    .first()
    .evaluate(
      (element, name) => getComputedStyle(element).getPropertyValue(name),
      property
    );
}

test("list skeletons are striped 9px bars led by a 14px ring", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  // Teams come from memberships; hold them so the list stays loading.
  await page.route("**/api/memberships", () => {});
  await page.goto(scopedPath("settings/teams"));

  const list = page.getByRole("status", { name: "Loading teams" });
  await expect(list).toBeVisible();
  const row = list.locator(".app-skel-row").first();
  await expect(row).toHaveCSS("height", "44px");
  const dot = row.locator(".app-skel--dot");
  await expect(dot).toHaveCSS("width", "14px");
  await expect(dot).toHaveCSS("border-radius", "50%");
  const bar = row.locator(".app-skel--main");
  await expect(bar).toHaveCSS("height", "9px");
  await expect(bar).toHaveCSS("border-top-left-radius", "2px");
  expect(await px(page, ".app-skel--main", "background-image")).toMatch(
    /^repeating-linear-gradient/u
  );
  // Static: no pulse.
  expect(await px(page, ".app-skel--main", "animation-name")).toBe("none");
});

test("the route loading state draws the board skeleton, two-up on a phone", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  // Hold the next page's server render so its loading boundary shows.
  const isModels = (url: URL) => url.pathname.endsWith("/models");
  await page.route(isModels, async (route) => {
    const headers = route.request().headers();
    // Let prefetches through so the loading boundary is known; hold the
    // navigation's own request.
    if (headers.rsc && !headers["next-router-prefetch"]) return;
    await route.fallback();
  });
  const prefetched = page.waitForResponse(
    (response) =>
      isModels(new URL(response.url())) &&
      Boolean(response.request().headers()["next-router-prefetch"])
  );
  // Settings swaps in its own sidebar; start from a page with the app nav.
  await page.goto(scopedPath("sandboxes"));
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  // Without the prefetched boundary there is nothing to show while held.
  await prefetched;

  for (const [width, tiles, rows] of [
    [1440, 3, 3],
    [390, 2, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 390) {
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await page.getByTestId("app-nav-models").last().click();
    const loading = page.getByRole("status", { name: "Please wait" });
    await expect(loading).toBeVisible();
    await expect(loading).toHaveText("Please wait");
    await expect(loading.locator(".app-skel-title")).toHaveCSS(
      "width",
      "160px"
    );
    await expect(loading.locator(".app-skel-title")).toHaveCSS(
      "height",
      "15px"
    );
    // The placeholder table is drawn but hidden from assistive technology.
    await expect(loading.locator('[role="table"]')).toHaveCount(1);
    await expect(loading.getByRole("table")).toHaveCount(0);
    await expect(loading.locator(".app-stat-tile:visible")).toHaveCount(tiles);
    await expect(loading.locator('[role="row"]:visible')).toHaveCount(rows);
    await expect(
      loading.locator('[role="row"] .app-skel--dot').first()
    ).toHaveCSS("width", "14px");
    if (width === 1440) {
      await page.goBack();
      await expect(loading).toHaveCount(0);
    }
  }
});

test("the settings loading state keeps the sidebar and uses kit bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    })
  );
  const isKeys = (url: URL) => url.pathname.endsWith("/settings/keys");
  await page.route(isKeys, async (route) => {
    const headers = route.request().headers();
    if (headers.rsc && !headers["next-router-prefetch"]) return;
    await route.fallback();
  });
  const prefetched = page.waitForResponse(
    (response) =>
      isKeys(new URL(response.url())) &&
      Boolean(response.request().headers()["next-router-prefetch"])
  );
  await page.goto(scopedPath("settings/account"));
  const nav = page.getByRole("navigation", { name: "Settings", exact: true });
  await expect(nav).toBeVisible();
  await prefetched;
  await nav.getByRole("link", { name: "Provider Keys" }).click();

  const loading = page.getByRole("status", { name: "Loading settings" });
  await expect(loading).toBeVisible();
  // The region carries its message as text, not only as its name.
  await expect(loading).toHaveText("Loading settings");
  await expect(nav).toBeVisible();
  const bar = loading.locator(".app-set-row .app-skel").first();
  await expect(bar).toHaveCSS("height", "9px");
  expect(
    await bar.evaluate((element) => getComputedStyle(element).backgroundImage)
  ).toMatch(/^repeating-linear-gradient/u);
});

test("a failed connections load shows the kit banner, and Retry reloads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  let failing = true;
  await page.route("**/api/connections", (route) =>
    failing
      ? fulfillJson(route, { error: "down" }, 500)
      : fulfillJson(route, { connections: [] })
  );
  await page.route(/\/api\/mcp-servers(?:\?.*)?$/, (route) =>
    fulfillJson(route, { servers: [] })
  );
  await page.goto(scopedPath("connections"));

  const banner = page
    .getByRole("alert")
    .filter({ hasText: "Unable to load connections." });
  await expect(banner).toBeVisible();
  await expect(banner).toHaveClass(/app-banner/u);
  const height = await banner.evaluate((element) => element.clientHeight);
  expect(height).toBeGreaterThanOrEqual(40);
  await expect(banner.locator('svg[data-state="fail"]')).toBeVisible();
  await expect(banner.locator("b")).toHaveText("Unable to load connections.");
  const retry = banner.getByRole("button", { name: "Retry" });
  await expect(retry).toHaveCSS("height", "28px");

  failing = false;
  await retry.click();
  await expect(banner).toHaveCount(0);
});
