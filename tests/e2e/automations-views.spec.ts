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
  // Header counts and "New automation" belong to the flows view only.
  await expect(page.getByTestId("automations-page-header")).toHaveCount(0);
  await expect(page.getByTestId("automations-new")).toHaveCount(0);

  await sectionTab(page, "Assignments").click();
  await expect(page).toHaveURL(/\/alex\/automations\?view=assignments$/);
  await expect(page.getByTestId("assignments-empty-state")).toBeVisible();
  await expect(page.getByTestId("triggers-empty-state")).toHaveCount(0);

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
  await page
    .locator(".react-flow__node")
    .filter({ hasText: "Reviewer A" })
    .click();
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
