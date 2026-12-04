import { expect, test } from "@playwright/test";
import {
  fulfillJson,
  setupWorkflowsPage,
} from "./helpers/flows-pane-theme-fixtures";

test("app sidebar owns primary navigation and collapses to the icon rail", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "light");
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    })
  );
  await page.route("**/api/billing/capacity", (route) =>
    fulfillJson(route, {
      version: "capacity_v2",
      plan: { name: "Plus" },
      account: { canManageBilling: true },
      hostedUsage: {
        includedRemainingCents: 0,
        purchasedRemainingCents: 2_500,
        spendableCents: 1_250,
      },
    })
  );
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/alex/automations");
  await page.waitForLoadState("networkidle");

  const sidebar = page.getByTestId("app-sidebar");
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByText("Plus", { exact: true })).toBeVisible();
  await expect(sidebar.getByText("$25.00 inference")).toBeVisible();
  await expect(
    sidebar.getByRole("link", { name: "Manage billing" })
  ).toBeVisible();
  for (const destination of [
    "control",
    "automations",
    "delivery",
    "observe",
    "agents",
    "models",
    "settings",
  ]) {
    await expect(page.getByTestId(`app-nav-${destination}`)).toBeVisible();
  }
  // The canvas lives on the Automations page.
  await expect(page.getByTestId("app-nav-automations")).toHaveAttribute(
    "aria-current",
    "page"
  );

  // Fixed 244px sidebar; the toggle (and ⌘B) collapse it to the 64px rail.
  const initialBox = await sidebar.boundingBox();
  expect(initialBox).not.toBeNull();
  expect(initialBox!.width).toBe(244);
  await expect(page.getByTestId("app-sidebar-resizer")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Collapse navigation", exact: true })
    .click();
  const widthAfterCollapse = (await sidebar.boundingBox())!.width;
  expect(widthAfterCollapse).toBe(64);
  await expect(sidebar).toHaveAttribute("data-compact", "true");
  await expect(
    page.getByRole("button", { name: "Expand navigation", exact: true })
  ).toBeVisible();
  await expect(page.getByTestId("app-nav-automations")).toHaveAttribute(
    "aria-label",
    "Automations"
  );
  for (const compactLabel of [
    ".app-sidebar-section-label",
    ".app-sidebar-link-label",
    ".app-sidebar-footer-label",
  ]) {
    await expect(sidebar.locator(compactLabel)).toHaveCount(0);
  }
  // The brand mark lives in the window chrome above the sidebar and stays
  // visible there when the sidebar is compact.
  const compactSidebarBox = await sidebar.boundingBox();
  const brandLink = page.locator('.app-chrome a[aria-label="Mogplex home"]');
  await expect(brandLink).toBeVisible();
  const brandLinkBox = await brandLink.boundingBox();
  expect(compactSidebarBox).not.toBeNull();
  expect(brandLinkBox).not.toBeNull();
  expect(brandLinkBox!.y + brandLinkBox!.height).toBeLessThanOrEqual(
    compactSidebarBox!.y
  );
});

test("between 1024 and 1279 the sidebar is the icon rail and the collapse toggle steps aside", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "light");
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    })
  );
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto("/alex/automations");
  await page.waitForLoadState("networkidle");

  const sidebar = page.getByTestId("app-sidebar");
  await expect(sidebar).toBeVisible();
  expect((await sidebar.boundingBox())!.width).toBe(64);
  // The rail is CSS-only: the stored choice stays expanded for 1280 and up,
  // and the toggle that could not change anything here is hidden.
  await expect(sidebar).toHaveAttribute("data-compact", "false");
  await expect(page.getByTestId("app-sidebar-toggle")).toBeHidden();
  await expect(sidebar.locator(".app-sidebar-link-label").first()).toBeHidden();
  await expect(page.getByTestId("app-nav-automations")).toBeVisible();
  await expect(page.getByTestId("app-nav-automations")).toHaveAttribute(
    "aria-current",
    "page"
  );

  // Growing past the rail restores the full width without a click.
  await page.setViewportSize({ width: 1300, height: 800 });
  expect((await sidebar.boundingBox())!.width).toBe(244);
  await expect(page.getByTestId("app-sidebar-toggle")).toBeVisible();
});

test("the phone navigation sheet closes on a primary link and keeps its scope switcher distinct", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "light");
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    })
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/alex/automations");
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Open navigation" }).click();
  const sheet = page.getByRole("dialog", { name: "Navigation" });
  await expect(sheet).toBeVisible();
  // One scope switcher per surface: the chrome's copy keeps its id while
  // hidden, the sheet's copy has its own, and the sheet has no resize grip.
  await expect(page.getByTestId("top-bar-personal-scope")).toHaveCount(1);
  await expect(sheet.getByTestId("nav-sheet-personal-scope")).toBeVisible();
  await expect(
    sheet.getByRole("separator", { name: "Resize sheet" })
  ).toHaveCount(0);

  await sheet.getByTestId("app-nav-sandboxes").click();
  await expect(page).toHaveURL(/\/alex\/sandboxes/);
  await expect(sheet).toBeHidden();
});
