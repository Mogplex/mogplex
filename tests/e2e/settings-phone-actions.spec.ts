// Settings primaries in the phone chrome (W5-TPL-03): below 1024px each page's
// one primary action sits in the 56px chrome in place of the avatar: Invite
// on Members, Save on Models, New key on Mogplex Keys, Add credit on Billing
// (Create team on Teams is pinned in phone-chrome.spec.ts). Invite and Add
// credit jump to their form. Desktop keeps the page head action. The status
// bar covers Settings too (W5-TPL-11).
import type { Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { capacitySummary } from "./helpers/billing";
import {
  expect,
  fulfillJson,
  mockTeamSettings,
  TEAM,
  TEAM_SETTINGS_PATH,
  test,
} from "./helpers/run-checks-fixtures";

const chromeAction = (page: Page) =>
  page.locator(".app-chrome .app-chrome-action");

async function expectChromeButton(page: Page, name: string) {
  const button = chromeAction(page).getByRole("button", {
    name,
    exact: true,
  });
  await expect(button).toBeVisible();
  expect((await button.boundingBox())?.height).toBe(28);
  // The avatar gives way, and the page head does not repeat the action.
  await expect(page.getByRole("button", { name: /^User menu/ })).toBeHidden();
  await expect(page.locator(".app-page-actions")).toBeHidden();
  return button;
}

async function billing(page: Page) {
  await enableScopedE2EAuth(page);
  await page.route("**/api/billing/capacity", (route) =>
    fulfillJson(route, capacitySummary())
  );
  await page.goto(scopedPath("settings/billing"));
  await expect(
    page.getByRole("heading", { name: "Add inference credit" })
  ).toBeAttached();
}

async function teamModels(page: Page) {
  await mockTeamSettings(page, "owner");
  await page.route(`**/api/teams/${TEAM.id}/models`, (route) =>
    fulfillJson(route, {
      modelAllowlist: ["openai/gpt-5.4"],
      viewer: { canManage: true },
    })
  );
  const catalog = [
    {
      id: "openai/gpt-5.4",
      provider: "openai",
      name: "GPT-5.4",
      context_length: 200_000,
      capabilities: ["tool-use"],
      is_available: true,
    },
  ];
  await page.route("**/api/models", (route) =>
    fulfillJson(route, {
      models: catalog,
      catalog: catalog.map((item) => ({ ...item, is_enabled: true })),
    })
  );
  await page.route(`**/api/teams/${TEAM.id}/decision-checks`, (route) =>
    fulfillJson(route, { enabled: true, viewer: { canManage: true } })
  );
  await page.goto(`${TEAM_SETTINGS_PATH}/models`);
  await expect(
    page.getByRole("switch", { name: "Restrict this team to selected models" })
  ).toBeVisible();
}

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Members: Invite in the chrome focuses the invite email", async ({
    page,
  }) => {
    await mockTeamSettings(page, "owner");
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);
    const invite = await expectChromeButton(page, "Invite");
    await invite.click();
    const email = page.getByLabel("Invite by email");
    await expect(email).toBeFocused();
    await expect(email).toBeInViewport();
  });

  test("Members: Invite scrolls back up to the email from the end of a long invite list", async ({
    page,
  }) => {
    await mockTeamSettings(page, "owner");
    const invites = Array.from({ length: 24 }, (_, index) => ({
      id: `invite-${index}`,
      email: `person${index}@example.com`,
      role: "developer",
      expiresAt: "2026-12-20T10:00:00Z",
      createdAt: "2026-12-04T10:00:00Z",
    }));
    await page.route(`**/api/teams/${TEAM.id}/members`, (route) =>
      fulfillJson(route, {
        team: TEAM,
        viewer: { role: "owner", canManage: true },
        members: [],
        invites,
      })
    );
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);
    // Scroll to the end of the list so the form is off-screen first.
    await page.getByText("person23@example.com").scrollIntoViewIfNeeded();
    const email = page.getByLabel("Invite by email");
    await expect(email).not.toBeInViewport();
    await chromeAction(page).getByRole("button", { name: "Invite" }).click();
    await expect(email).toBeFocused();
    await expect(email).toBeInViewport();
  });

  test("Members: a viewer gets no chrome action", async ({ page }) => {
    await mockTeamSettings(page, "viewer");
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);
    await expect(
      page.getByRole("heading", { name: "Members", level: 1 })
    ).toBeAttached();
    await expect(chromeAction(page)).toBeHidden();
    await expect(page.getByLabel("Invite by email")).toHaveCount(0);
  });

  test("Models: Save sits in the chrome, not at the end of the list", async ({
    page,
  }) => {
    await teamModels(page);
    await expectChromeButton(page, "Save");
    await expect(
      page.getByRole("button", { name: "Save model allowlist" })
    ).toBeHidden();
  });

  test("Mogplex Keys: New key in the chrome opens the create dialog", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.route("**/api/settings/api-keys", (route) =>
      fulfillJson(route, { keys: [] })
    );
    await page.goto(scopedPath("settings/mogplex-keys"));
    const newKey = await expectChromeButton(page, "New key");
    await expect(
      page.getByRole("button", { name: "Generate new key" })
    ).toBeHidden();
    await newKey.click();
    await expect(page.getByLabel("Key name")).toBeVisible();
  });

  test("Billing: Add credit in the chrome moves to the credit amounts", async ({
    page,
  }) => {
    await billing(page);
    const addCredit = await expectChromeButton(page, "Add credit");
    await addCredit.click();
    const firstAmount = page
      .getByRole("group", { name: "Choose credit amount" })
      .getByRole("button")
      .first();
    await expect(firstAmount).toBeFocused();
    await expect(firstAmount).toBeInViewport();
  });

  test("Settings shows the status bar's summary row", async ({ page }) => {
    await billing(page);
    await expect(
      page.getByRole("button", { name: /^Show status: / })
    ).toBeVisible();
  });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the actions stay in the page head and the status bar shows", async ({
    page,
  }) => {
    await mockTeamSettings(page, "owner");
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);
    await expect(
      page.getByRole("heading", { name: "Members", level: 1 })
    ).toBeVisible();
    // Members' Invite is the form's own button; the chrome stays empty.
    await expect(chromeAction(page)).toBeHidden();
    await expect(
      page.getByRole("button", { name: /^User menu/ })
    ).toBeVisible();
    await expect(page.locator(".app-statusbar")).toBeVisible();
  });
});
