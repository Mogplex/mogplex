import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  connectedUser,
  fulfillJson,
  mockProjectsDashboard,
  secondaryRepo,
  syncedRepo,
} from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { automationsListFixture } from "./helpers/automations-list-fixtures";
import { setupWorkflowsPage } from "./helpers/flows-pane-theme-fixtures";
import { buildSandboxFixture } from "./helpers/sandbox-fixtures";

// Computed sizes retry until layout settles; a bounding box read
// mid-transition is off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

async function openAutomations(page: Page) {
  await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
  await page.route("**/api/triggers", (route) => fulfillJson(route, []));
  await page.goto("/alex/automations");
}

test.describe("Automations on the kit", () => {
  test("desktop: 28px section tabs, 24px filter chips, 44px rows grouped by state", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAutomations(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Automations" })
    ).toBeVisible();
    await px(page.getByRole("tab", { name: "Flows" }), "height", 28);
    await px(page.getByTestId("automations-new"), "height", 32);
    expect(await gridColumns(page.getByTestId("automations-templates"))).toBe(
      4
    );
    await px(page.getByTestId("automations-filter-all"), "height", 24);
    await px(page.getByTestId("automation-row-flow-1"), "height", 44);

    // Every state is showing, so the rows sit under their group labels.
    const groups = page
      .getByTestId("automations-table")
      .locator(".app-section-label");
    await expect(groups).toHaveText([
      /^Needs attention/,
      /^Live/,
      /^Paused/,
      /^Draft/,
    ]);
    // Needs attention cuts across the lifecycle, so Live still shows two
    // groups. A single group keeps its label too, as on the board.
    await page.getByTestId("automations-filter-live").click();
    await expect(groups).toHaveText([/^Needs attention/, /^Live/]);
    await page.getByTestId("automations-filter-paused").click();
    await expect(groups).toHaveText([/^Paused/]);
    await expect(page.locator('[data-testid^="automation-row-"]')).toHaveCount(
      1
    );
  });

  test("phone: New sits in the top bar, templates go 2-up, rows become cards", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAutomations(page);

    await expect(page.locator(".app-chrome-title")).toHaveText("Automations");
    // New takes the avatar's place in the top bar, and opens the picker.
    const newButton = page
      .locator(".app-chrome-action")
      .getByTestId("automations-new");
    await expect(newButton).toHaveText("New");
    await expect(page.getByTestId("automations-new")).toHaveCount(1);
    await expect.soft(page.locator(".app-chrome .app-avatar")).toBeHidden();
    await newButton.click();
    await expect(page.getByTestId("flow-template-picker")).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await gridColumns(page.getByTestId("automations-templates"))).toBe(
      2
    );

    const row = page.getByTestId("automation-row-flow-1");
    await expect(row).toHaveCSS("display", "flex");
    await expect(row.getByTestId("automation-run-sparkline")).toBeHidden();
    await expect(row).toContainText("PR review");
    await expect(row.getByTestId("automation-status")).toBeVisible();
    // No detail card on a phone, so the card keeps its "…".
    await expect
      .soft(row.getByRole("button", { name: "Actions for PR review" }))
      .toBeVisible();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    const triggersTab = page.getByRole("tab", { name: "Triggers" });
    await triggersTab.click();
    await expect(page).toHaveURL(/\/alex\/automations\?view=triggers$/);
    await expect(page.getByTestId("triggers-empty-state")).toBeVisible();
    await expect(page.getByTestId("automations-new")).toHaveCount(0);
    // The tab row stays mounted across the switch, so focus stays on the tab.
    await expect(triggersTab).toBeFocused();
  });
});

test("the triggers deep link leaves the flows requests idle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
  await page.route("**/api/triggers", (route) => fulfillJson(route, []));
  // The triggers pane loads installations for its own empty state; the flows
  // list and its templates are what must wait for the Flows tab.
  const flowsRequests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (
      pathname === "/api/flows" ||
      pathname.startsWith("/api/flows/templates")
    ) {
      flowsRequests.push(pathname);
    }
  });
  await page.goto("/alex/automations?view=triggers");
  await expect(page.getByTestId("triggers-empty-state")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Triggers" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  expect(flowsRequests).toEqual([]);

  // Switching to Flows is what starts them.
  await page.getByRole("tab", { name: "Flows" }).click();
  await expect(page.getByTestId("automation-row-flow-1")).toBeVisible();
  expect(flowsRequests).toContain("/api/flows");
});

async function openSandboxes(page: Page) {
  await enableScopedE2EAuth(page);
  const sandboxes = [
    ["running", "2026-12-04", "mogplex/agent-live"],
    ["stopped", "2026-12-03", "release/2.x"],
  ].map(([status, createdAt, branch]) => ({
    ...buildSandboxFixture({
      repoId: syncedRepo.id,
      sandboxRecordId: status,
      sandboxId: `sbx_${status}`,
      status,
      createdAt,
      healthStatus: status,
    }),
    working_branch: branch,
    base_branch: "main",
  }));
  await mockProjectsDashboard(page, {
    user: connectedUser,
    repos: [syncedRepo],
    sandboxes,
  });
  await page.goto(scopedPath("sandboxes"));
}

test.describe("Sandboxes on the kit", () => {
  test("desktop: 28px search and filter, 44px rows with the actions in the row", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSandboxes(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Sandboxes" })
    ).toBeVisible();
    await px(page.locator(".app-search"), "height", 28);
    await px(page.getByRole("group", { name: "Sandbox filter" }), "height", 28);
    // The filter counts what each option shows.
    await expect(
      page.getByRole("button", { name: "Live + pending 1" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "All 2" })).toBeVisible();
    const row = page.getByTestId("sandbox-row-running");
    await px(row, "height", 44);
    await expect(row).toContainText("mogplex/agent-live");
    // At 1440 the branch chip runs to its natural width, and the actions fit
    // their column without clipping.
    const fits = (locator: Locator) =>
      locator.evaluate((element) => element.scrollWidth <= element.clientWidth);
    await expect
      .poll(() =>
        fits(
          row
            .locator(".app-chip")
            .filter({ hasText: "mogplex/agent-live" })
            .locator("span")
        )
      )
      .toBe(true);
    await expect.poll(() => fits(row.locator(".sbx-actions"))).toBe(true);
    await expect(row.getByTestId("sandbox-status")).toHaveAttribute(
      "data-state",
      "run"
    );
    // Decorative: the status text beside it already names the state.
    await expect(row.getByTestId("sandbox-status")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    // One line: the sandbox id moves into the repository cell's tooltip.
    await expect(row).not.toContainText("Sandbox sbx_running");
    await expect(row.locator(".app-cell--main")).toHaveAttribute(
      "title",
      /^Sandbox sbx_running · Created /
    );
    // The row opens the workspace; the text actions follow the board.
    await expect(
      row.getByRole("link", {
        name: "Open workspace for acme/demo-app mogplex/agent-live",
      })
    ).toHaveCount(1);
    // A modified click leaves the page in place and opens a new tab.
    const [tab] = await Promise.all([
      page.context().waitForEvent("page"),
      row
        .getByRole("link", {
          name: "Open workspace for acme/demo-app mogplex/agent-live",
        })
        .click({ modifiers: ["ControlOrMeta"] }),
    ]);
    await tab.close();
    await expect(page).toHaveURL(/\/sandboxes$/);
    await px(row.getByRole("link", { name: "Open preview" }), "height", 28);
    await expect(
      row.getByRole("link", { name: "Observability" })
    ).toBeVisible();
    await expect(
      row.getByRole("button", { name: "Delete", exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: /^All \d+$/ }).click();
    const stopped = page.getByTestId("sandbox-row-stopped");
    await expect(stopped).toContainText("stopped");
    await expect(stopped.getByTestId("sandbox-status")).toHaveAttribute(
      "data-state",
      "draft"
    );
  });

  test("between 1024 and 1279 the Last active column drops out", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await openSandboxes(page);
    const row = page.getByTestId("sandbox-row-running");
    await expect(row).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "Last active" })
    ).toBeHidden();
    await expect(row.locator(".sbx-time")).toHaveCount(1);
    await expect(row.locator(".sbx-time")).toBeHidden();
    await expect(row.getByRole("link", { name: "Open preview" })).toBeVisible();
  });

  test("phone: rows become cards that keep the actions and never widen the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openSandboxes(page);

    const row = page.getByTestId("sandbox-row-running");
    await expect(row).toHaveCSS("display", "flex");
    await expect(row).toContainText("Last active");
    // On the card every action sits behind "…".
    await expect(
      row.getByRole("button", { name: "Delete", exact: true })
    ).toBeHidden();
    await row.getByRole("button", { name: /^Sandbox actions/ }).click();
    for (const item of [
      "Open workspace",
      "Open preview",
      "Observability",
      "Delete",
    ]) {
      await expect(
        page.getByRole("menuitem", { name: item, exact: true })
      ).toBeVisible();
    }
    await page.keyboard.press("Escape");
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});

async function openDelivery(page: Page) {
  await enableScopedE2EAuth(page);
  await mockProjectsDashboard(page, {
    user: connectedUser,
    repos: [syncedRepo, secondaryRepo],
    sandboxes: [],
  });
  await page.route("**/api/github/pulls?**", (route) =>
    fulfillJson(route, {
      pulls: [
        {
          number: 1312,
          title: "Fix retry backoff on checkout webhook",
          state: "open",
          html_url: "https://github.com/acme/demo-app/pull/1312",
          user: { login: "mogplex[bot]" },
          additions: 84,
          deletions: 12,
          changed_files: 4,
        },
        {
          number: 1308,
          title: "Bump next from 16.4.0 to 16.4.1",
          state: "open",
          html_url: "https://github.com/acme/demo-app/pull/1308",
          user: { login: "dependabot[bot]" },
          additions: 3,
          deletions: 3,
          changed_files: 2,
        },
      ],
      diff: null,
    })
  );
  await page.goto(scopedPath("delivery?tab=pulls"));
}

test.describe("Delivery on the kit", () => {
  test("desktop: three environment cards, 28px tabs, 44px pull request rows", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openDelivery(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Delivery" })
    ).toBeVisible();
    expect(await gridColumns(page.getByLabel("Environments"))).toBe(3);
    const tab = page.getByRole("tab", { name: "Pull requests" });
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await px(tab, "height", 28);
    const row = page.getByTestId("delivery-pull-1312");
    await px(row, "height", 44);
    await expect(
      row.getByRole("cell", { name: "#1312", exact: true })
    ).toBeVisible();
    await expect(row).toContainText("agent");
    await expect(row).toContainText("+84 −12");
    await expect(
      row.getByRole("link", { name: "View #1312 on GitHub" })
    ).toBeVisible();
  });

  test("phone: environments stack, the PR number moves under the title", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDelivery(page);

    expect(await gridColumns(page.getByLabel("Environments"))).toBe(1);
    const row = page.getByTestId("delivery-pull-1312");
    await expect(row).toHaveCSS("display", "flex");
    await expect(row).toContainText("acme/demo-app #1312");
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});
