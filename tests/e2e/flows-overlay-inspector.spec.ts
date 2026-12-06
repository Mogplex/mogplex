import { expect, test, type Page } from "@playwright/test";
import {
  notifyPatchGraph,
  setupPatchEditor,
  stubAssistantTurns,
} from "./helpers/flows-assistant-patch-fixtures";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";
import {
  buildFailedRunDetail,
  buildSucceededRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

const INSPECTOR_PREFERENCE_KEY = "mplex.flows.inspectorCollapsed";
const grid = (page: Page) => page.locator(".flows-pane-grid");
const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"] .flows-node-card`);

/** Minimizes the docked inspector the way a person does, saving the preference. */
async function collapseInspector(page: Page) {
  await page.getByRole("button", { name: "Minimize inspector" }).click();
  await expectInspectorCollapsed(page);
}

async function expectInspectorCollapsed(page: Page) {
  await expect(grid(page)).toHaveClass(/flows-pane-grid-inspector-collapsed/);
  await expect(page.getByTestId("flows-right-sheet")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Expand inspector" })
  ).toBeVisible();
}

async function expectInspectorExpanded(page: Page) {
  await expect(grid(page)).not.toHaveClass(
    /flows-pane-grid-inspector-collapsed/
  );
  await expect(page.getByTestId("flows-right-sheet")).toBeVisible();
}

/** The saved preference, which a diff, patch or replay must never change. */
function savedPreference(page: Page) {
  return page.evaluate(
    (key) => window.localStorage.getItem(key),
    INSPECTOR_PREFERENCE_KEY
  );
}

async function openVersionOne(page: Page) {
  await page.getByTestId("flow-version-menu").click();
  await page.getByTestId("flow-version-1").click();
}

test.describe("Inspector during a version diff or assistant patch", () => {
  test("should expand a collapsed inspector for a version diff, and Escape closes the diff and collapses it again", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "label-pr")).toBeVisible();
    await collapseInspector(page);

    await openVersionOne(page);
    await expect(canvasNode(page, "agent-1")).toHaveAttribute(
      "data-variant",
      "changed"
    );
    // The diff's explanation and its way out are on screen at once.
    await expectInspectorExpanded(page);
    await expect(page.getByTestId("flow-patch-review")).toContainText(
      "v1 vs draft"
    );
    await expect(page.getByTestId("flow-version-restore")).toBeVisible();
    await expect(
      page.getByTestId("flow-patch-review").getByRole("button", {
        name: "Close",
        exact: true,
      })
    ).toBeVisible();
    expect(await savedPreference(page)).toBe("true");

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(canvasNode(page, "agent-1")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expect(canvasNode(page, "label-pr")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expectInspectorCollapsed(page);
    expect(await savedPreference(page)).toBe("true");
    // Escape closes without restoring: the draft is as it was.
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");
    expect(
      getFlow()
        .draft_graph.nodes.map((node) => node.id)
        .sort()
    ).toEqual(["agent-1", "end", "label-pr", "start"]);
  });

  test("should close the version diff before the open composer reacts to Escape", async ({
    page,
  }) => {
    await setupPatchEditor(page, "light");
    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-assistant-toggle").click();
    await openVersionOne(page);
    await expect(page.getByTestId("flow-patch-review")).toBeVisible();

    const input = page.getByTestId("flow-assistant-input");
    await input.fill("half-typed request");
    // A request would replace the comparison with a patch, so sending waits.
    await expect(page.getByTestId("flow-assistant-send")).toBeDisabled();
    await expect(page.getByTestId("flow-assistant-send")).toHaveAttribute(
      "title",
      "Close the version comparison to ask for changes"
    );
    await input.press("Escape");
    // The diff closes first; the composer and its text are left alone, and
    // the request can be sent again.
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(input).toHaveValue("half-typed request");
    await expect(page.getByTestId("flow-assistant-send")).toBeEnabled();

    await input.press("Escape");
    await expect(input).toHaveValue("");
    // The chat is pinned: on an empty field Escape only leaves it.
    await input.press("Escape");
    await expect(input).not.toBeFocused();
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();
  });

  test("should open a collapsed inspector for the chat and keep it open through a patch", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    await stubAssistantTurns(page, [
      { summary: "Notify #ops on failure.", graph: notifyPatchGraph },
    ]);
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "agent-1")).toBeVisible();
    await collapseInspector(page);

    // The chat is pinned in the inspector, so Assistant opens the panel, and
    // that is the person's own choice: it is saved.
    await page.getByTestId("flow-assistant-toggle").click();
    await expectInspectorExpanded(page);
    const input = page.getByTestId("flow-assistant-input");
    await expect(input).toBeFocused();
    expect(await savedPreference(page)).toBe("false");

    await input.fill("Post to #ops when the review fails.");
    await input.press("Enter");
    await expect(page.getByTestId("flow-assistant-composer")).toHaveAttribute(
      "data-state",
      "pending"
    );
    await expect(page.getByTestId("flow-patch-review")).toContainText(
      "Patch · 2 changes"
    );

    // Escape on an empty refine field leaves the chat; the patch waits for
    // Accept or Discard.
    const refine = page.getByTestId("flow-assistant-refine");
    await refine.press("Escape");
    await expect(refine).not.toBeFocused();
    await expect(page.getByTestId("flow-patch-review")).toBeVisible();

    await page.getByTestId("flow-assistant-discard").click();
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(
      page.locator('.react-flow__node[data-id="notify-ops"]')
    ).toHaveCount(0);
    await expectInspectorExpanded(page);
  });
});

test.describe("Inspector during a run replay", () => {
  test("should expand a collapsed inspector while a run is replayed and collapse it again on Escape", async ({
    page,
  }) => {
    await stubFlowsPage(page);
    await stubReplayRuns(page, [
      buildFailedRunDetail(),
      buildSucceededRunDetail(),
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "agent-a")).toBeVisible();
    await collapseInspector(page);

    await page.getByRole("button", { name: "Expand runs" }).click();
    await page.getByTestId("flow-runs-strip-run-job-ok").click();
    await expect(page.getByTestId("flow-replay-banner")).toContainText(
      "succeeded"
    );
    await expectInspectorExpanded(page);
    await expect(page.getByTestId("flows-inspector-tab-run")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await expectInspectorCollapsed(page);
    expect(await savedPreference(page)).toBe("true");
  });

  test("should keep a minimize made during a replay to that replay only", async ({
    page,
  }) => {
    await stubFlowsPage(page);
    await stubReplayRuns(page, [
      buildFailedRunDetail(),
      buildSucceededRunDetail(),
    ]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "agent-a")).toBeVisible();
    await expectInspectorExpanded(page);

    await page.getByRole("button", { name: "Expand runs" }).click();
    await page.getByTestId("flow-runs-strip-run-job-ok").click();
    await expect(page.getByTestId("flow-replay-banner")).toContainText(
      "succeeded"
    );
    await collapseInspector(page);
    expect(await savedPreference(page)).not.toBe("true");

    // Leaving the replay brings back the saved (expanded) inspector...
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await expectInspectorExpanded(page);

    // ...and the next replay starts expanded rather than minimized.
    await page.getByRole("button", { name: "Expand runs" }).click();
    await page.getByTestId("flow-runs-strip-run-job-ok").click();
    await expect(page.getByTestId("flow-replay-banner")).toContainText(
      "succeeded"
    );
    await expectInspectorExpanded(page);
    expect(await savedPreference(page)).not.toBe("true");
  });
});
