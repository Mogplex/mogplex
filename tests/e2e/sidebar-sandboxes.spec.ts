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
  await expect(
    page.getByText("Sandbox running", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(
    page.getByText(/^(Sandbox (running|stopped)|Sandbox was never created)$/)
  ).toHaveText([
    "Sandbox running",
    "Sandbox stopped",
    "Sandbox was never created",
  ]);
  await expect(page.getByText("Sandbox pending", { exact: true })).toHaveCount(
    0
  );
  await expect(page.getByText("Launch failed", { exact: true })).toBeVisible();
  await expect(
    page.getByText("The repository could not be cloned for this launch.")
  ).toBeVisible();
  await expect(page.getByText(/bad_request/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open Workspace", disabled: true })
  ).toHaveCount(1);
  // Health, observability and stop live behind the row menu; a failed launch
  // has no sandbox to open.
  await page
    .getByTestId("sandbox-row-error")
    .getByRole("button", { name: /^Sandbox actions/ })
    .click();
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
  await page.getByRole("button", { name: "All", exact: true }).click();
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
  await expect(page.getByText("Sandbox was never created")).toHaveCount(0);
  expect(deletes).toBe(1);
});
