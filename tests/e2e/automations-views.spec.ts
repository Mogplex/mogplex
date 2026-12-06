import { expect, test, type Page } from "@playwright/test";
import { fulfillJson } from "./helpers/activation-fixtures";
import {
  primaryModifier,
  stubFlowsPage,
} from "./helpers/flows-pane-keyboard-fixtures";
import { setupWorkflowsPage } from "./helpers/flows-pane-theme-fixtures";

async function mockTriggersAndAssignments(page: Page) {
  await page.route("**/api/triggers", (route) => fulfillJson(route, []));
  await page.route("**/api/assignments**", (route) => fulfillJson(route, []));
}

function sectionTab(page: Page, name: string) {
  return page
    .getByRole("tablist", { name: "Automation sections" })
    .getByRole("tab", { name });
}

test("should switch between flows, triggers, and assignments with the URL in sync", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark");
  await mockTriggersAndAssignments(page);

  await page.goto("/alex/automations");
  await expect(sectionTab(page, "Flows")).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.getByTestId("automations-page-header")).toBeVisible();
  await expect(page.getByTestId("automations-new")).toBeVisible();

  await sectionTab(page, "Triggers").click();
  await expect(page).toHaveURL(/\/alex\/automations\?view=triggers$/);
  await expect(page.getByTestId("triggers-empty-state")).toBeVisible();
  // The head keeps its shape on every section: a subtitle, and the
  // section's own action in place of "New automation".
  const header = page.getByTestId("automations-page-header");
  await expect(header).toBeVisible();
  await expect
    .soft(header)
    .toContainText("GitHub events that start an agent directly");
  await expect(page.getByTestId("automations-new")).toHaveCount(0);
  await expect
    .soft(header.getByRole("button", { name: "New trigger" }))
    .toBeVisible();

  await sectionTab(page, "Assignments").click();
  await expect(page).toHaveURL(/\/alex\/automations\?view=assignments$/);
  await expect(page.getByTestId("assignments-empty-state")).toBeVisible();
  await expect(page.getByTestId("triggers-empty-state")).toHaveCount(0);
  await expect
    .soft(header)
    .toContainText("Legacy repository and agent pairings");
  // Assignments are read-only: the note says so, and there is no action.
  await expect
    .soft(page.getByTestId("assignments-read-only"))
    .toContainText("Read-only");
  await expect.soft(header.getByRole("button")).toHaveCount(0);

  await sectionTab(page, "Flows").click();
  await expect(page).toHaveURL(/\/alex\/automations$/);
  await expect(page.getByTestId("automations-page-header")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/alex\/automations\?view=assignments$/);
  await expect(sectionTab(page, "Assignments")).toHaveAttribute(
    "aria-selected",
    "true"
  );
});

test("should open the section named by a deep link and keep the Automations nav item active", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark");
  await mockTriggersAndAssignments(page);

  await page.goto("/alex/automations?view=triggers");
  await expect(sectionTab(page, "Triggers")).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.getByTestId("triggers-empty-state")).toBeVisible();
  await expect(page.getByTestId("app-nav-automations")).toHaveAttribute(
    "aria-current",
    "page"
  );
});

test("should keep the rest of the query when switching sections", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark");
  await mockTriggersAndAssignments(page);

  await page.goto(
    "/alex/automations?flow=flow-1&installation=42&view=triggers"
  );
  await expect(page.getByTestId("triggers-empty-state")).toBeVisible();

  await sectionTab(page, "Flows").click();
  await expect(page).toHaveURL(
    /\/alex\/automations\?flow=flow-1&installation=42$/
  );
  await sectionTab(page, "Assignments").click();
  await expect(page).toHaveURL(
    /\/alex\/automations\?flow=flow-1&installation=42&view=assignments$/
  );
});

test("should save a pending flow edit when leaving the editor before autosave fires", async ({
  page,
}) => {
  // Dock mode: at narrower widths the inspector is a sheet over the header.
  await page.setViewportSize({ width: 1600, height: 900 });
  const { getFlow } = await stubFlowsPage(page);
  await mockTriggersAndAssignments(page);

  await page.goto("/alex/automations/flow-1");
  await page.waitForLoadState("networkidle");
  // Docked, the inspector shows the automation's notes while nothing is selected.
  const notes = page.getByPlaceholder(
    "Capture intent, guardrails, and context for this flow."
  );
  await notes.click();
  await page.keyboard.press(`${primaryModifier}+A`);
  await page.keyboard.type("Saved on leaving");
  // Well inside the 900 ms autosave debounce.
  await page.getByTestId("flow-editor-back").click();
  await expect(page).toHaveURL(/\/alex\/automations$/);
  await expect(page.getByTestId("automations-table")).toBeVisible();

  await expect.poll(() => getFlow().notes).toBe("Saved on leaving");
});

test("should draw triggers and assignments as kit rows with status icons", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark");
  const minutesAgo = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();
  const trigger = {
    installation_id: 101,
    is_default: false,
    agents: { id: "agent-1", name: "Reviewer", slug: "reviewer", model: null },
  };
  const deletes: string[] = [];
  await page.route("**/api/triggers**", (route) => {
    if (route.request().method() === "DELETE") {
      deletes.push(route.request().url());
      return fulfillJson(route, { ok: true });
    }
    return fulfillJson(route, [
      {
        ...trigger,
        id: "t1",
        event: "pr_opened",
        enabled: true,
        last_run_status: "failed",
        last_run_started_at: minutesAgo(4),
        failed_24h: 2,
      },
      {
        ...trigger,
        id: "t2",
        event: "push",
        enabled: false,
        last_run_status: null,
        last_run_started_at: null,
      },
    ]);
  });
  let assignmentsFail = true;
  await page.route("**/api/assignments**", (route) =>
    assignmentsFail
      ? fulfillJson(route, { error: "Assignments are unavailable" }, 500)
      : fulfillJson(route, [])
  );
  await page.goto("/alex/automations?view=triggers");

  const rows = page.getByTestId("trigger-row");
  await expect(rows).toHaveCount(2);
  await expect
    .soft(rows.nth(0).getByTestId("trigger-status"))
    .toHaveAttribute("data-state", "fail");
  await expect
    .soft(rows.nth(1).getByTestId("trigger-status"))
    .toHaveAttribute("data-state", "paused");
  await expect
    .soft(rows.nth(0))
    .toContainText(/PR · \d+m ago · failed · 2 failed \/ 24h/);
  await expect.soft(rows.nth(1)).toContainText("Push · never run");

  // Deleting a trigger asks first, naming it; Cancel sends nothing.
  await rows
    .nth(1)
    .getByRole("button", { name: "Delete Push trigger for Reviewer" })
    .click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Delete the Push trigger for Reviewer?");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  expect(deletes).toEqual([]);
  await rows
    .nth(1)
    .getByRole("button", { name: "Delete Push trigger for Reviewer" })
    .click();
  await confirm.getByRole("button", { name: "Delete trigger" }).click();
  await expect.poll(() => deletes.length).toBe(1);
  expect(deletes[0]).toContain("id=t2");
  // The head's New trigger opens the form; there is no toolbar under the tabs.
  await page
    .getByTestId("automations-page-header")
    .getByRole("button", { name: "New trigger" })
    .click();
  await expect(page.getByRole("button", { name: "Create" })).toBeVisible();
  // Leaving Triggers drops the form; coming back shows the list alone.
  await sectionTab(page, "Flows").click();
  await sectionTab(page, "Triggers").click();
  await expect(page.getByTestId("trigger-row")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Create" })).toHaveCount(0);
  // So does leaving by the browser's Back button.
  await page
    .getByTestId("automations-page-header")
    .getByRole("button", { name: "New trigger" })
    .click();
  await expect(page.getByRole("button", { name: "Create" })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/view=triggers/);
  await sectionTab(page, "Triggers").click();
  await expect(page.getByTestId("trigger-row")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Create" })).toHaveCount(0);

  // A failed assignments load says so in a notice, with a retry.
  await sectionTab(page, "Assignments").click();
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Failed to load assignments" });
  await expect(alert).toBeVisible();
  assignmentsFail = false;
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("assignments-empty-state")).toBeVisible();
});
