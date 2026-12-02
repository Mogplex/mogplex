import { expect, test } from "@playwright/test";
import {
  notifyPatchGraph,
  savedNodeIds,
  setupPatchEditor,
  stubAssistantTurns,
} from "./helpers/flows-assistant-patch-fixtures";
import {
  buildFailedRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

test("replaying a run drops a pending patch and keeps the assistant and versions out of it", async ({
  page,
}) => {
  const { getFlow } = await setupPatchEditor(page, "dark");
  await stubReplayRuns(page, [buildFailedRunDetail()]);
  await stubAssistantTurns(page, [
    { summary: "Notify #ops on failure.", graph: notifyPatchGraph },
  ]);
  await page.goto("/alex/automations/flow-1");

  await page.getByTestId("flow-assistant-toggle").click();
  await page.getByTestId("flow-assistant-input").fill("Post to #ops.");
  await page.getByTestId("flow-assistant-input").press("Enter");
  await expect(page.getByTestId("flow-assistant-composer")).toHaveAttribute(
    "data-state",
    "pending"
  );

  await page.getByRole("button", { name: "Expand runs" }).click();
  await page.getByTestId("flow-runs-strip-run-job-failed").click();
  await expect(page.getByTestId("flow-replay-banner")).toBeVisible();

  // Replay wins: the patch, its ghosts and the composer are gone.
  await expect(page.getByTestId("flow-assistant-composer")).toHaveCount(0);
  await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
  await expect(
    page.locator('.react-flow__node[data-id="notify-ops"]')
  ).toHaveCount(0);
  await expect(page.getByTestId("flow-assistant-toggle")).toBeDisabled();

  // Versions wait for the replay to end as well.
  await page.getByTestId("flow-version-menu").click();
  await expect(page.getByTestId("flow-version-1")).toHaveAttribute(
    "data-disabled",
    ""
  );
  await expect(page.getByTestId("flow-version-list")).toContainText(
    "Leave the run replay to compare versions."
  );
  await page.keyboard.press("Escape");

  // Nothing of the patch reached the draft.
  expect(savedNodeIds(getFlow().draft_graph)).toEqual([
    "agent-1",
    "end",
    "label-pr",
    "start",
  ]);
});
