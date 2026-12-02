import { expect, test } from "@playwright/test";
import { setupWorkflowsPage } from "./helpers/flows-pane-theme-fixtures";

test("the Automations route gives a new user a clear creation path", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark", { flows: [] });

  await page.goto("/alex/automations");
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", { name: "Automations" })
  ).toBeVisible();
  await expect(page.getByTestId("automations-table-empty")).toContainText(
    "No automations yet"
  );
  await expect(
    page.getByTestId("automations-template-pr-review")
  ).toBeEnabled();
  await expect(page.getByTestId("automations-template-blank")).toBeEnabled();

  await page.getByTestId("automations-new").click();
  await expect(page.getByTestId("flow-template-picker")).toBeVisible();
  await expect(page.getByText("Start from a working graph")).toBeVisible();
});

test("the editor's automation menu opens the trigger setup controls", async ({
  page,
}) => {
  await setupWorkflowsPage(page, "dark");

  await page.goto("/alex/automations/flow-1");
  await page.waitForLoadState("networkidle");

  await page.getByTestId("flow-switcher").click();
  await page.getByTestId("flow-trigger-setup-button").click();

  await expect(page.getByTestId("flows-inspector-header")).toContainText(
    "Trigger · GitHub"
  );
  await expect(page.getByTestId("flow-trigger-event")).toBeVisible();
});
