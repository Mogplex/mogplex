import { expect, test } from "@playwright/test";
import {
  automationsListFixture,
  listFlow,
} from "./helpers/automations-list-fixtures";
import {
  connectedUser,
  flowPayload,
  flowRun,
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
    // Rows lead with the kit's status icons, named for their group.
    const status = (id: string) =>
      page.getByTestId(`automation-row-${id}`).getByTestId("automation-status");
    await expect(status("flow-failing")).toHaveAccessibleName(
      "Needs attention"
    );
    await expect
      .soft(status("flow-failing"))
      .toHaveAttribute("data-state", "fail");
    await expect.soft(status("flow-1")).toHaveAttribute("data-state", "done");
    await expect
      .soft(status("flow-paused"))
      .toHaveAttribute("data-state", "paused");
    await expect(status("flow-draft")).toHaveAccessibleName("Draft");
    await expect
      .soft(status("flow-draft"))
      .toHaveAttribute("data-state", "draft");
    // The Needs attention chip carries the warn icon.
    await expect
      .soft(
        page
          .getByTestId("automations-filter-attention")
          .locator('svg[data-state="warn"]')
      )
      .toHaveCount(1);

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

  test("should draw seven days of runs as a line with failed days marked", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "light", {
      flows: automationsListFixture(),
    });
    await page.goto("/alex/automations");

    const failingLine = page
      .getByTestId("automation-row-flow-failing")
      .getByTestId("automation-run-sparkline");
    await expect(failingLine).toHaveAttribute(
      "aria-label",
      "5 runs in 7 days, 2 failed"
    );
    await expect.soft(failingLine).toHaveAttribute("width", "64");
    await expect(failingLine.locator("polyline")).toHaveCount(1);
    await expect(failingLine.locator('[data-failed="true"]')).toHaveCount(2);
    const healthyLine = page
      .getByTestId("automation-row-flow-1")
      .getByTestId("automation-run-sparkline");
    await expect(healthyLine).toHaveAttribute(
      "aria-label",
      "20 runs in 7 days, 0 failed"
    );
    // Without failures, only the last day carries a dot.
    await expect(healthyLine.locator("circle")).toHaveCount(1);
    await expect(healthyLine.locator('[data-failed="true"]')).toHaveCount(0);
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
    // From 1280px a click selects it for the detail card, which opens it.
    const row = page.getByTestId("automation-row-flow-1");
    await row.getByRole("link", { name: "PR review", exact: true }).click();
    await expect(row).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/alex\/automations$/);
    await page.getByTestId("automation-detail-open").click();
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

  test("should show the selected automation in a detail card beside the list from 1280px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // The viewer owns PR review, so the card names them as its owner.
    const flows = automationsListFixture().map((flow) =>
      flow.id === "flow-1" ? { ...flow, user_id: connectedUser.id } : flow
    );
    await setupWorkflowsPage(page, "dark", { flows });
    const prRun = (id: string, number: number, title: string) => ({
      ...flowRun,
      id,
      repo: { id: "repo-1", full_name: "acme/web" },
      metadata: { pr_number: number, pr_title: title },
    });
    await page.route(/\/api\/flows\/flow-1\/runs\?limit=4$/, (route) =>
      fulfillJson(route, {
        runs: [
          prRun("run-pr-1308", 1308, "bump next 16.4.1"),
          {
            ...flowRun,
            id: "7c1e08b2aa",
            source_type: "schedule",
            metadata: null,
          },
          prRun("run-pr-1307", 1307, "fix flaky login test"),
          prRun("run-pr-1306", 1306, "update readme"),
        ],
      })
    );
    await page.goto("/alex/automations");

    // The first row the table draws is selected to start with.
    const card = page.getByTestId("automation-detail");
    await expect(
      page.getByTestId("automation-row-flow-failing")
    ).toHaveAttribute("aria-selected", "true");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      "Dependabot triage"
    );

    await page
      .getByTestId("automation-row-flow-1")
      .getByRole("link", { name: "PR review", exact: true })
      .click();
    await expect(
      page.getByTestId("automation-row-flow-failing")
    ).not.toHaveAttribute("aria-selected", "true");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      "PR review"
    );
    await expect(card).toContainText("Live");
    await expect(card).toContainText("Success100%");
    await expect(card).toContainText("Runs · 7d20");
    await expect(card).toContainText("Cost · 7d$8.40");
    await expect(card).toContainText("TriggerGitHub · PR opened");
    await expect(card).toContainText("HarnessMogplex");
    await expect(card).toContainText("ModelDefault from settings");
    await expect(card).toContainText("Average run~$0.42 / run");
    await expect.soft(card).toContainText("OwnerAlex");

    // Runs name their pull request, or their source and a short id.
    const runs = card.getByTestId("automation-detail-run");
    await expect(runs).toHaveCount(4);
    await expect
      .soft(runs.nth(0))
      .toContainText("acme/web#1308 bump next 16.4.1");
    await expect.soft(runs.nth(1)).toContainText("Schedule · 7c1e08b");
    // The card runs beside everything under the tabs, as on the board, so
    // the whole card, Open editor included, fits a 1440 x 900 window.
    const cardTop = (await card.boundingBox())?.y ?? 0;
    const templatesTop =
      (await page.getByTestId("automations-templates").boundingBox())?.y ?? 0;
    expect.soft(cardTop).toBeLessThan(templatesTop);
    const open = card.getByTestId("automation-detail-open");
    await expect.soft(open).toBeInViewport({ ratio: 1 });
    // In a shorter window the card overflows, and its foot stays on screen.
    await page.setViewportSize({ width: 1440, height: 720 });
    await expect.soft(open).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(card.getByRole("link", { name: "View runs" })).toHaveAttribute(
      "href",
      /\/alex\/automations\/flow-1\?tab=runs|\/alex\/automations\/flow-1\/runs/
    );
    await expect(card.getByTestId("automation-detail-open")).toHaveAttribute(
      "href",
      /\/alex\/automations\/flow-1$/
    );

    // On a window shorter than the card, it stays inside the window and
    // its body scrolls instead.
    await page.setViewportSize({ width: 1440, height: 600 });
    await expect
      .poll(async () => (await card.boundingBox())?.height ?? 0)
      .toBeLessThanOrEqual(600);
    expect
      .soft(
        await card
          .getByTestId("automation-detail-body")
          .evaluate((body) => body.scrollHeight > body.clientHeight)
      )
      .toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });

    // With the card beside it, rows have no "…"; the card carries the actions.
    await expect
      .soft(
        page
          .getByTestId("automations-table")
          .getByRole("button", { name: /^Actions for / })
      )
      .toHaveCount(0);
    await expect
      .soft(card.getByRole("button", { name: "Actions for PR review" }))
      .toBeVisible();

    // A double click opens the editor straight away.
    await page.getByTestId("automation-row-flow-1").dblclick();
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
  });

  test("should open the editor when a row's link is activated from the keyboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations");
    await expect(page.getByTestId("automation-detail")).toBeVisible();
    await page
      .getByTestId("automation-row-flow-1")
      .getByRole("link", { name: "PR review", exact: true })
      .press("Enter");
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
  });

  test("should keep rows as plain links without a detail card below 1280px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations");
    await expect(page.getByTestId("automations-table")).toBeVisible();
    await expect(page.getByTestId("automation-detail")).toHaveCount(0);
    // Without the card, each row keeps its "…" for Duplicate and Delete.
    await expect
      .soft(
        page
          .getByTestId("automation-row-flow-1")
          .getByRole("button", { name: "Actions for PR review" })
      )
      .toBeVisible();

    await page
      .getByTestId("automation-row-flow-1")
      .getByRole("link", { name: "PR review", exact: true })
      .click();
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
  });

  test("should count flows and triggers on the section tabs", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    let triggerRequests = 0;
    await page.route("**/api/triggers", (route) => {
      triggerRequests += 1;
      return fulfillJson(
        route,
        ["t1", "t2", "t3"].map((id) => ({
          id,
          installation_id: 101,
          event: "push",
          enabled: true,
          is_default: false,
          agents: null,
          last_run_status: null,
          last_run_started_at: null,
        }))
      );
    });
    await page.goto("/alex/automations");
    await expect(page.getByRole("tab", { name: "Flows" })).toHaveText("Flows4");
    // The tab row never loads a list itself: Triggers counts once its tab has.
    await expect(page.getByRole("tab", { name: "Triggers" })).toHaveText(
      "Triggers"
    );
    expect(triggerRequests).toBe(0);
    await page.getByRole("tab", { name: "Triggers" }).click();
    await expect(page.getByRole("tab", { name: "Triggers" })).toHaveText(
      "Triggers3"
    );
    await expect(page.getByRole("tab", { name: "Flows" })).toHaveText("Flows4");
    await expect(page.getByRole("tab", { name: "Assignments" })).toHaveText(
      "Assignments"
    );
  });
});
