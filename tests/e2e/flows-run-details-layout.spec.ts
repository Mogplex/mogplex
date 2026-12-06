import { expect, test, type Page } from "@playwright/test";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";
import type { FlowRunDetail } from "@/lib/types";
import {
  buildFailedRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

// The run details on the board: a one-row header, four summary tiles, the
// actions as pills, node execution with status icons and a count. Below
// 1024px it is a full-screen sheet with a back arrow and one scroll column.

async function openDetails(
  page: Page,
  width: number,
  height: number,
  detail: FlowRunDetail = buildFailedRunDetail()
) {
  await page.setViewportSize({ width, height });
  await stubFlowsPage(page);
  await stubReplayRuns(page, [detail]);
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

test("phone: touch-sized controls, dispatch glyphs that match the outcome, and an Attempts tile that adds to its value", async ({
  page,
}) => {
  const failed = buildFailedRunDetail();
  const dispatchEvent = (
    outcome: FlowRunDetail["dispatch_events"][number]["outcome"],
    second: number
  ): FlowRunDetail["dispatch_events"][number] => ({
    id: `dispatch-${outcome}`,
    event_kind: "control",
    outcome,
    reason: null,
    metadata: null,
    created_at: new Date(
      Date.parse(failed.created_at) + second * 1000
    ).toISOString(),
  });
  const dialog = await openDetails(page, 390, 844, {
    ...failed,
    start_attempts: 2,
    last_start_source: "manual_retry",
    dispatch_events: [
      dispatchEvent("started", 1),
      dispatchEvent("cancel_requested", 2),
      dispatchEvent("cancelled", 3),
      dispatchEvent("reconciled", 4),
    ],
  });

  // The board's 44px phone hit areas: Back, and the action pills at 40px.
  const back = (await dialog
    .getByRole("button", { name: "Back" })
    .boundingBox())!;
  expect.soft(back.width).toBeGreaterThanOrEqual(44);
  expect.soft(back.height).toBeGreaterThanOrEqual(44);
  const retry = (await dialog
    .getByTestId("run-details-actions")
    .getByRole("button", { name: "Retry run", exact: true })
    .boundingBox())!;
  expect.soft(retry.height).toBe(40);

  // A cancel in progress reads as running; outcomes that are neither a
  // success nor a failure carry no glyph rather than "did not run".
  const glyph = (outcome: string) =>
    dialog.locator(`[data-outcome="${outcome}"]`).getByRole("img");
  await expect.soft(glyph("started")).toHaveAttribute("data-status", "done");
  await expect
    .soft(glyph("cancel_requested"))
    .toHaveAttribute("data-status", "running");
  await expect.soft(glyph("cancelled")).toHaveCount(0);
  await expect.soft(glyph("reconciled")).toHaveCount(0);

  // The tile's meta adds the last start's source instead of repeating "2".
  const attempts = dialog
    .getByTestId("run-details-summary")
    .locator(".app-stat-tile", { hasText: "Attempts" });
  await expect.soft(attempts).toContainText("Last start · manual retry");
  await expect.soft(attempts).not.toContainText("start attempts");
});
