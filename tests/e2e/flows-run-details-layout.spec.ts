import { expect, test, type Page } from "@playwright/test";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";
import {
  buildFailedRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

// The run details on the board: a one-row header, four summary tiles, the
// actions as pills, node execution with status icons and a count. Below
// 1024px it is a full-screen sheet with a back arrow and one scroll column.

async function openDetails(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await stubFlowsPage(page);
  await stubReplayRuns(page, [buildFailedRunDetail()]);
  await page.goto("/alex/automations/flow-1/runs/job-failed");
  await page.getByTestId("flow-replay-details").click();
  const dialog = page.getByTestId("run-details-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("run-details-summary")).toBeVisible();
  return dialog;
}

const top = async (page: Page, testId: string) =>
  (await page.getByTestId(testId).boundingBox())?.y ?? Number.NaN;

test("desktop: one-row header, four tiles across, actions and node count", async ({
  page,
}) => {
  const dialog = await openDetails(page, 1440, 900);

  const header = dialog.getByTestId("run-details-header");
  const headerBox = await header.boundingBox();
  expect(headerBox!.height).toBeLessThanOrEqual(56);
  await expect(header.getByTestId("run-details-status")).toHaveText("failed");
  await expect(header.getByRole("button", { name: "Back" })).toBeHidden();
  await expect(header.getByRole("button", { name: "Close" })).toBeVisible();

  const tiles = dialog.locator(".app-stat-tiles");
  const columns = await tiles.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );
  expect(columns).toBe(4);

  // The board's dates: 24-hour, month first, the year only in the header.
  await expect(header).toContainText(
    /started [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{2}:\d{2}:\d{2}/
  );
  const overview = dialog.getByTestId("run-details-overview");
  await expect(
    overview.getByText(/^[A-Z][a-z]{2} \d{1,2}, \d{2}:\d{2}:\d{2}$/)
  ).toHaveCount(2);

  // Left column, top to bottom: actions, overview, latest reason, technical.
  const leftColumn = await Promise.all(
    [
      "run-details-actions",
      "run-details-overview",
      "run-details-reason",
      "run-details-technical",
    ].map((testId) => top(page, testId))
  );
  expect(leftColumn).toEqual([...leftColumn].sort((a, b) => a - b));

  const actions = dialog.getByTestId("run-details-actions");
  await expect(
    actions.getByRole("button", { name: "Retry run", exact: true })
  ).toBeVisible();
  await expect(
    actions.getByRole("link", { name: "Open transcript" })
  ).toBeVisible();
  await expect(dialog.getByTestId("run-details-nodes")).toContainText(
    "3 of 4 nodes ran"
  );
  // The failed node opens under its row; status icons replace the pills.
  await expect(
    dialog.getByRole("button", { name: /Reviewer B/ })
  ).toHaveAttribute("aria-expanded", "true");
  await expect(
    dialog.getByTestId("run-details-nodes").locator("[data-status='fail']")
  ).toHaveCount(1);
});

test("phone: a full-screen sheet with one scroll column in the board's order", async ({
  page,
}) => {
  const dialog = await openDetails(page, 390, 844);

  const box = await dialog.boundingBox();
  expect(box!.x).toBe(0);
  expect(box!.y).toBe(0);
  expect(box!.width).toBe(390);
  expect(box!.height).toBe(844);

  const order = await Promise.all(
    [
      "run-details-summary",
      "run-details-actions",
      "run-details-nodes",
      "run-details-overview",
      "run-details-ai-calls",
    ].map((testId) => top(page, testId))
  );
  expect(order).toEqual([...order].sort((a, b) => a - b));

  // One scroll: the body scrolls, the overview inside it does not.
  const body = dialog.getByTestId("run-details-body");
  expect(
    await body.evaluate(
      (element) => element.scrollHeight > element.clientHeight
    )
  ).toBe(true);
  const overview = dialog.getByTestId("run-details-overview");
  expect(
    await overview.evaluate(
      (element) => element.scrollHeight <= element.clientHeight
    )
  ).toBe(true);

  await dialog.getByRole("button", { name: "Back" }).click();
  await expect(dialog).toBeHidden();
});
