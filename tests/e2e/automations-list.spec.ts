import { expect, test } from "@playwright/test";
import {
  automationsListFixture,
  listFlow,
} from "./helpers/automations-list-fixtures";
import {
  flowPayload,
  fulfillJson,
  setupWorkflowsPage,
} from "./helpers/flows-pane-theme-fixtures";

test.describe("Automations list", () => {
  test("should summarize the automations and filter them by state and search", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations");

    await expect(page.getByTestId("automations-summary")).toHaveText(
      "2 live · 1 draft · $8.85 last 7 days"
    );
    const rows = page.locator('[data-testid^="automation-row-"]');
    await expect(rows).toHaveCount(4);
    await expect(
      page
        .getByTestId("automation-row-flow-failing")
        .getByTestId("automation-status")
    ).toHaveText("Needs attention");
    await expect(
      page
        .getByTestId("automation-row-flow-draft")
        .getByTestId("automation-status")
    ).toHaveText("Draft");

    await page.getByTestId("automations-filter-attention").click();
    await expect(
      page.getByTestId("automations-filter-attention")
    ).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId("automation-row-flow-failing")).toBeVisible();

    await page.getByTestId("automations-filter-paused").click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId("automation-row-flow-paused")).toBeVisible();

    await page.getByTestId("automations-filter-all").click();
    await page.getByTestId("automations-search").fill("mogplex/docs");
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId("automation-row-flow-draft")).toBeVisible();

    await page.getByTestId("automations-search").fill("nothing like this");
    await expect(page.getByTestId("automations-table-empty")).toHaveText(
      "No automations match this filter."
    );
  });

  test("should find automations by the GitHub account they run for", async ({
    page,
  }) => {
    const flows = automationsListFixture().map((flow) =>
      flow.id === "flow-paused" ? { ...flow, installation_id: 202 } : flow
    );
    await setupWorkflowsPage(page, "dark", { flows });
    await page.route("**/api/github/installations", (route) =>
      fulfillJson(route, [
        {
          id: "inst-1",
          installation_id: 101,
          account_login: "webrenew",
          account_type: "Organization",
          repositories: [],
        },
        {
          id: "inst-2",
          installation_id: 202,
          account_login: "alex-personal",
          account_type: "User",
          repositories: [],
        },
      ])
    );
    await page.goto("/alex/automations");

    const rows = page.locator('[data-testid^="automation-row-"]');
    await expect(rows).toHaveCount(4);
    // The scheduled automation is bound to one account; the GitHub triggers
    // run for every connected account.
    await page.getByTestId("automations-search").fill("alex-personal");
    await expect(rows).toHaveCount(4);
    await page.getByTestId("automations-search").fill("WEBRENEW");
    await expect(rows).toHaveCount(3);
    await expect(page.getByTestId("automation-row-flow-paused")).toHaveCount(0);
  });

  test("should draw seven days of runs with failed runs marked", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "light", {
      flows: automationsListFixture(),
    });
    await page.goto("/alex/automations");

    const failingBars = page
      .getByTestId("automation-row-flow-failing")
      .getByTestId("automation-run-bars");
    await expect(failingBars).toHaveAttribute(
      "aria-label",
      "5 runs in 7 days, 2 failed"
    );
    await expect(failingBars.locator('[data-failed="true"]')).toHaveCount(2);
    await expect(
      page
        .getByTestId("automation-row-flow-1")
        .getByTestId("automation-run-bars")
    ).toHaveAttribute("aria-label", "20 runs in 7 days, 0 failed");
    await expect(page.getByTestId("automation-row-flow-draft")).toContainText(
      "No runs"
    );
    await expect(page.getByTestId("automation-row-flow-1")).toContainText(
      "$0.42"
    );
  });

  test("should open the editor from a row on the icon rail and come back to the list", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations");
    await expect(page.getByTestId("app-sidebar")).toHaveAttribute(
      "data-compact",
      "false"
    );

    // The row is a link named after the automation, stretched over its cells.
    await page
      .getByTestId("automation-row-flow-1")
      .getByRole("link", { name: "PR review", exact: true })
      .click();
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
    await expect(page.getByTestId("flow-editor-header")).toBeVisible();
    await expect(page.getByTestId("flow-name-input")).toHaveValue(
      flowPayload.name
    );
    // Inside the editor the app navigation is the icon rail, Automations active.
    await expect(page.getByTestId("app-sidebar")).toHaveAttribute(
      "data-compact",
      "true"
    );
    await expect(page.getByTestId("app-nav-automations")).toHaveAttribute(
      "aria-current",
      "page"
    );
    // The list's title, filters, and New automation do not repeat in the editor.
    await expect(page.getByTestId("automations-page-header")).toHaveCount(0);
    await expect(page.getByTestId("automations-new")).toHaveCount(0);

    await page.getByTestId("flow-editor-back").click();
    await expect(page).toHaveURL(/\/alex\/automations$/);
    await expect(page.getByTestId("automations-table")).toBeVisible();
    await expect(page.getByTestId("app-sidebar")).toHaveAttribute(
      "data-compact",
      "false"
    );
  });

  test("should create a draft from a template in one click and open it", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    const created = listFlow("flow-new", {
      name: "Pull request review",
      status: "inactive",
    });
    let createBody: Record<string, unknown> | null = null;
    await page.route("**/api/flows", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      createBody = route.request().postDataJSON();
      await fulfillJson(route, created, 201);
    });
    await page.route("**/api/flows/flow-new", (route) =>
      fulfillJson(route, created)
    );
    await page.route(/\/api\/flows\/flow-new\/runs\?/, (route) =>
      fulfillJson(route, { runs: [] })
    );

    await page.goto("/alex/automations");
    await page.getByTestId("automations-template-pr-review").click();

    await expect(page).toHaveURL(/\/alex\/automations\/flow-new$/);
    await expect(page.getByTestId("flow-name-input")).toHaveValue(
      "Pull request review"
    );
    expect(createBody).toMatchObject({
      installation_id: 101,
      template_id: "pr-review",
    });
  });
});
