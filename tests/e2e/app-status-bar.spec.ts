import { expect, test, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
} from "./helpers/automation-control-plane-fixtures";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";
import { buildSandboxFixture } from "./helpers/sandbox-fixtures";

const pendingApproval = (id: string) => ({
  id,
  job_run_id: `job-${id}`,
  flow_id: "flow-1",
  node_id: "node-1",
  wait_config: { kind: "manual_approval", message: "Ship it?" },
  created_at: "2026-11-30T12:00:00Z",
  expires_at: null,
});

test("status bar shows the session's repository, branch, sandbox, and waiting work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.route("**/api/flows/approvals", (route) =>
    fulfillJson(route, {
      approvals: [pendingApproval("a"), pendingApproval("b")],
      hasMore: false,
    })
  );
  await mockControlWorkspace(page);

  const bar = page.locator(".app-statusbar");
  await expect(bar).toContainText("acme/widgets · work/one");
  await expect(bar).toContainText("sandbox: running");
  await expect(bar).toContainText("sessions: none running in this tab");
  const attention = bar.getByRole("link", { name: "needs attention: 2" });
  await expect(attention).toHaveAttribute(
    "href",
    /\/observability\?view=attention$/
  );
  await expect(bar).toContainText(/updates: (live|connecting|offline)/);

  // Operational state only: no clock, version string, or setup hint.
  await expect(bar).not.toContainText("mogplex v");
  await expect(bar).not.toContainText(/\d{1,2}:\d{2}:\d{2}/);
  await expect(bar).not.toContainText("next:");

  await bar.getByRole("button", { name: "Sandboxes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Sandboxes,/ })
  ).toHaveAttribute("aria-pressed", "true");
});

test("status bar keeps the setup hint only when no repository is available", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await page.route("**/api/repos**", (route) => fulfillJson(route, []));
  await page.route("**/api/flows/approvals", (route) =>
    fulfillJson(route, { error: "Failed to load approvals" }, 500)
  );
  await page.goto(scopedPath("control"));

  const bar = page.locator(".app-statusbar");
  await expect(bar).toContainText("next: Sync repositories");
  await expect(bar).toContainText("sessions: none running in this tab");
  // An approvals failure hides the count instead of reporting zero.
  await expect(bar).not.toContainText("needs attention");
  await expect(bar).not.toContainText("acme/");
});

async function openAutomationsWithWork(page: Page) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.route("**/api/sandbox", (route) =>
    fulfillJson(route, {
      sandboxes: ["one", "two"].map((id) =>
        buildSandboxFixture({
          repoId: `repo-${id}`,
          sandboxRecordId: `sandbox-${id}`,
        })
      ),
    })
  );
  await page.route("**/api/flows/approvals", (route) =>
    fulfillJson(route, {
      approvals: ["a", "b", "c"].map(pendingApproval),
      hasMore: false,
    })
  );
  await page.goto(scopedPath("automations"));
}

test("status bar reports sandboxes and waiting work on every route with 12px status icons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const streams: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/realtime/")) streams.push(request.url());
  });
  await openAutomationsWithWork(page);

  const bar = page.locator(".app-statusbar");
  await expect(bar).toContainText("sandboxes: 2 running");
  await expect(bar).toContainText("needs attention: 3");
  await expect(bar).not.toContainText("●");
  await expect(
    bar.locator('[data-status-segment="sandbox"] svg[data-state="run"]')
  ).toHaveCSS("width", "12px");
  await expect(
    bar.locator('[data-status-segment="attention"] svg[data-state="warn"]')
  ).toHaveCSS("width", "12px");

  // The bar loads the list once; it opens no realtime stream of its own.
  expect(streams).toEqual([]);

  // Off Command Center, Sandboxes goes to the Sandboxes page.
  await expect(
    bar.getByRole("link", { name: "Sandboxes", exact: true })
  ).toHaveAttribute("href", /\/sandboxes$/);
});

test("phone status is one 36px summary row with an icon and a chevron", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAutomationsWithWork(page);

  const row = page.getByRole("button", {
    name: "Show status: 2 running · 3 need attention",
  });
  await expect(row).toBeVisible();
  const box = await row.boundingBox();
  expect(box?.height).toBe(36);
  expect(box?.width).toBe(390);
  await expect(row.locator('svg[data-state="warn"]')).toHaveCSS(
    "width",
    "12px"
  );
  await expect(row.locator("svg").last()).toHaveCSS("width", "14px");

  await row.click();
  const sheet = page.getByRole("dialog", { name: "Status" });
  await expect(sheet).toContainText("sandboxes: 2 running");
  // The sheet keeps the Sandboxes control the desktop strip has.
  await sheet.getByRole("link", { name: "Sandboxes", exact: true }).click();
  await expect(page).toHaveURL(/\/sandboxes$/u);
  await expect(sheet).toBeHidden();
});

test("Command Center on a phone uses the same summary row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockControlWorkspace(page);

  const row = page.getByRole("button", { name: /^Show status: / });
  await expect(row).toContainText("sandbox running");
  expect((await row.boundingBox())?.height).toBe(36);
  await expect(page.locator('[data-status-segment="sessions"]')).toHaveCount(0);
});
