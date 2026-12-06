// Board system states inside the shell: the not-found state has a 16px
// search icon, the board copy, a mono `missing path ·` line and two 28px
// actions; the route error has a 16px alert icon, a mono reference line and
// a 28px "Try again" led by a refresh icon.
import { expect, test, type Locator } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
} from "./helpers/automation-control-plane-fixtures";

async function expectMonoReference(line: Locator) {
  await expect(line).toHaveCSS("font-size", "12px");
  expect(
    await line.evaluate((element) => getComputedStyle(element).fontFamily)
  ).toMatch(/mono/iu);
}

for (const width of [1440, 390]) {
  test(`not found in the shell draws the board state (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await enableScopedE2EAuth(page);
    const path = scopedPath("settings/no-such-section");
    await page.goto(path);
    await expect(page.getByTestId("dashboard-shell")).toBeVisible();

    const state = page.locator(".app-empty");
    await expect(
      state.getByRole("heading", {
        level: 2,
        name: "This path is not in the foundry.",
      })
    ).toBeVisible();
    await expect(state.locator("> svg")).toHaveCSS("width", "16px");
    const reference = state.locator(".app-empty-ref");
    await expect(reference).toHaveText(`missing path · ${path}`);
    await expectMonoReference(reference);
    const home = state.getByRole("link", { name: "Return to Mogplex" });
    await expect(home).toHaveAttribute("href", scopedPath("control"));
    await expect(home).toHaveCSS("height", "28px");
    const signIn = state.getByRole("link", { name: "Sign in" });
    await expect(signIn).toHaveAttribute("href", "/login");
    await expect(signIn).toHaveCSS("height", "28px");
  });
}

test("a route error in the shell draws the board error state", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await page.route("**/api/repos**", (route) => fulfillJson(route, []));
  await page.route("**/api/agents**", (route) => fulfillJson(route, []));
  await page.goto(`${scopedPath("agents")}?routeError=1`);

  const state = page.getByRole("alert").filter({
    hasText: "Something went wrong",
  });
  await expect(state).toBeVisible();
  await expect(state.locator("> svg")).toHaveCSS("width", "16px");
  const reference = state.locator(".app-empty-ref");
  await expect(reference).toHaveText("Reference: route-fixture-422");
  await expectMonoReference(reference);
  const retry = state.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toHaveCSS("height", "28px");
  await expect(retry.locator("svg")).toBeVisible();
});
