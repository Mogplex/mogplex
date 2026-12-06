import { expect, test } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  connectedUser,
  fulfillJson,
  initializeTrackedEvents,
  mockProjectsDashboard,
  syncedRepo,
} from "./helpers/activation-fixtures";

import { buildSandboxFixture } from "./helpers/sandbox-fixtures";

for (const compact of [false, true]) {
  test(`sandboxes have their own destination and old repositories URLs land in Command Center (${compact ? "compact" : "expanded"})`, async ({
    page,
  }, testInfo) => {
    await initializeTrackedEvents(page);
    await enableScopedE2EAuth(page);
    await mockProjectsDashboard(page, {
      user: connectedUser,
      repos: [syncedRepo],
      sandboxes: [],
    });
    await page.route("**/api/memberships", (route) =>
      fulfillJson(route, {
        personal: { slug: "alex", name: "Alex", avatarUrl: null },
        teams: [],
      })
    );
    await page.addInitScript((collapsed) => {
      localStorage.setItem("mogplex.appSidebar.collapsed", String(collapsed));
    }, compact);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(scopedPath("sandboxes"));

    const sandboxes = page.getByTestId("app-nav-sandboxes");
    await expect(
      page.getByRole("heading", { name: "Sandboxes", exact: true })
    ).toBeVisible();
    await expect(sandboxes).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("app-nav-workspaces")).toHaveCount(0);
    await expect(page.getByTestId("app-nav-control")).not.toHaveAttribute(
      "aria-current",
      "page"
    );
    await page.screenshot({ path: testInfo.outputPath("sandboxes.png") });

    await page.getByRole("link", { name: "Back to Command Center" }).click();
    await expect(page).toHaveURL(scopedPath("control"));

    await page.goto(scopedPath("projects/repositories"));
    await expect(page).toHaveURL(scopedPath("control"));
    await page.goto(scopedPath("projects/repositories/sandboxes"));
    await expect(page).toHaveURL(scopedPath("sandboxes"));
  });
}

test("sandbox history shows recent activity and offers previews only for live sandboxes", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  const sandboxes = [
    ["stopped", "2026-12-03"],
    ["error", "2026-11-01"],
    ["running", "2026-10-01"],
  ].map(([status, createdAt]) => ({
    ...buildSandboxFixture({
      repoId: syncedRepo.id,
      sandboxId: status === "error" ? "pending" : status,
      sandboxRecordId: status,
      status,
      createdAt,
      healthStatus: status,
    }),
    working_branch: status === "error" ? "dependabot/update" : "main",
    base_branch: "main",
  }));
  const failed = sandboxes.find((sandbox) => sandbox.status === "error")!;
  failed.error_summary = {
    current_error: "Sandbox request rejected: bad_request: git clone failed",
    display_error: "Sandbox request rejected: bad_request: git clone failed",
    last_preview_error: null,
    last_boot_error: null,
    has_errors: true,
  };
  await mockProjectsDashboard(page, {
    user: connectedUser,
    repos: [syncedRepo],
    sandboxes,
  });
  await page.goto(scopedPath("sandboxes"));
  await expect(page.getByTestId("sandbox-row-running")).toBeVisible();
  await page.getByRole("button", { name: /^All \d+$/ }).click();
  // Running first, then newest; the id and creation time sit in the
  // repository cell's tooltip, and a failed launch never shows "pending".
  await expect
    .poll(() =>
      page
        .locator('[data-testid^="sandbox-row-"]')
        .evaluateAll((rows) =>
          rows.map((row) => row.getAttribute("data-testid"))
        )
    )
    .toEqual([
      "sandbox-row-running",
      "sandbox-row-stopped",
      "sandbox-row-error",
    ]);
  const failedMain = page
    .getByTestId("sandbox-row-error")
    .locator(".app-cell--main");
  await expect(failedMain).toHaveAttribute(
    "title",
    /^Sandbox was never created/
  );
  await expect(page.getByText(/Sandbox pending/)).toHaveCount(0);
  await expect(page.getByText("Launch failed", { exact: true })).toBeVisible();
  await expect(
    page.getByText("The repository could not be cloned for this launch.")
  ).toBeVisible();
  await expect(page.getByText(/bad_request/)).toHaveCount(0);
  // A failed launch has no sandbox to open: its row is not a link, and the
  // menu's workspace and health items are disabled.
  await expect(
    page
      .getByTestId("sandbox-row-error")
      .getByRole("link", { name: /^Open workspace for/ })
  ).toHaveCount(0);
  await expect(
    page
      .getByTestId("sandbox-row-running")
      .getByRole("link", { name: "Open workspace for acme/demo-app main" })
  ).toHaveCount(1);
  await page
    .getByTestId("sandbox-row-error")
    .getByRole("button", { name: /^Sandbox actions/ })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Open workspace" })
  ).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.getByRole("menuitem", { name: "Open health" })
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Open preview" })).toHaveCount(1);
});

test("deleting a failed launch requires confirmation inside the app", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  const failed = {
    ...buildSandboxFixture({
      repoId: syncedRepo.id,
      sandboxId: "pending",
      sandboxRecordId: "failed-launch",
      status: "error",
    }),
    working_branch: "dependabot/package-update",
    base_branch: "main",
  };
  await mockProjectsDashboard(page, {
    user: connectedUser,
    repos: [syncedRepo],
    sandboxes: [failed],
  });
  let deletes = 0;
  await page.route("**/api/sandbox/failed-launch", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    deletes++;
    await fulfillJson(route, { ok: true });
  });
  await page.goto(scopedPath("sandboxes"));
  await page.getByRole("button", { name: /^All \d+$/ }).click();
  const trigger = page.getByRole("button", { name: "Delete", exact: true });
  await trigger.click();
  const dialog = page.getByRole("alertdialog", {
    name: "Delete launch record?",
  });
  await expect(dialog).toContainText("dependabot/package-update");
  await expect(dialog).toContainText(syncedRepo.full_name);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(deletes).toBe(0);
  await trigger.click();
  await dialog.getByRole("button", { name: "Delete record" }).click();
  await expect(page.getByTestId("sandbox-row-failed-launch")).toHaveCount(0);
  expect(deletes).toBe(1);
});
