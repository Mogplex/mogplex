import { openCanvasMenu } from "./helpers/flows-canvas-menu";
import { expect, test, type Page } from "@playwright/test";
import {
  notifyPatchGraph,
  patchDraftGraph,
  versionOneGraph,
  refinedPatchGraph,
  savedNodeIds,
  savedXs,
  setupPatchEditor,
  strictlyIncreasing,
  stubAssistantTurns,
} from "./helpers/flows-assistant-patch-fixtures";

const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"] .flows-node-card`);

/** A node's position in flow coordinates, read from React Flow's transform. */
function nodeTransform(page: Page, id: string) {
  return page
    .locator(`.react-flow__node[data-id="${id}"]`)
    .evaluate((node) => (node as HTMLElement).style.transform);
}

/** The composer's left edge, less the zoom pill's right edge plus the 16px gutter. */
async function zoomPillClearance(page: Page) {
  const composer = await page
    .getByTestId("flow-assistant-composer")
    .boundingBox();
  const zoom = await page.getByTestId("flow-canvas-zoom").boundingBox();
  if (!composer || !zoom) throw new Error("composer or zoom pill not drawn");
  return composer.x - (zoom.x + zoom.width + 16);
}

async function askAssistant(page: Page, request: string) {
  await page.getByTestId("flow-assistant-toggle").click();
  const input = page.getByTestId("flow-assistant-input");
  await input.fill(request);
  await input.press("Enter");
  await expect(page.getByTestId("flow-assistant-composer")).toHaveAttribute(
    "data-state",
    "pending"
  );
}

test.describe("Automation assistant patch", () => {
  test("should draw the patch as ghosts with its cost and connections, and accept it as one undoable step", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    const requests = await stubAssistantTurns(page, [
      {
        summary: "On a failed review, post to #ops and flag the PR.",
        graph: notifyPatchGraph,
      },
    ]);
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "agent-1")).toBeVisible();

    await askAssistant(page, "Post to #ops when the review fails.");

    // The patch is on the real canvas, not in a side chat.
    await expect(canvasNode(page, "notify-ops")).toHaveAttribute(
      "data-variant",
      "ghost"
    );
    await expect(canvasNode(page, "notify-ops")).toContainText(
      "+ Slack · Send Slack message"
    );
    await expect(canvasNode(page, "label-attention")).toHaveAttribute(
      "data-variant",
      "ghost"
    );
    await expect(canvasNode(page, "agent-1")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expect(
      page.locator(".react-flow__edge.flows-edge-patch-added")
    ).toHaveCount(3);

    const composer = page.getByTestId("flow-assistant-composer");
    await expect(composer).toContainText("Post to #ops when the review fails.");
    await expect(page.getByTestId("flow-assistant-patch-chips")).toContainText(
      "+2 nodes"
    );
    await expect(page.getByTestId("flow-assistant-patch-chips")).toContainText(
      "+3 edges"
    );
    await expect(
      page.getByTestId("flow-assistant-connection-slack")
    ).toHaveAttribute("data-ok", "true");
    await expect(
      page.getByTestId("flow-assistant-connection-github")
    ).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("flow-assistant-cost-delta")).toHaveText(
      "no cost change"
    );

    const diff = composer.getByRole("list", { name: "Proposed changes" });
    await expect(diff).toContainText(
      "Connect NEXTJS-REVIEWER (error) → Notify #ops"
    );
    await diff.getByText("Add Notify #ops", { exact: true }).click();
    await expect(diff.getByText(/Review failed for/)).toBeVisible();

    // The inspector lists the changes, and the palette folds to its strip.
    await expect(page.getByTestId("flow-patch-review")).toContainText(
      "Patch · 2 changes"
    );
    await expect(
      page.getByTestId("flow-patch-change-notify-ops")
    ).toContainText("Add Notify #ops on error of NEXTJS-REVIEWER");
    await expect(page.locator(".flows-pane-grid")).toHaveClass(
      /flows-pane-grid-sidebar-collapsed/
    );

    // The composer sent the conversation, never a request the draft already holds.
    expect(requests).toHaveLength(1);

    await page.getByTestId("flow-assistant-accept").click();
    await expect(canvasNode(page, "notify-ops")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expect(
      page.locator(".react-flow__edge.flows-edge-patch-added")
    ).toHaveCount(0);
    await expect(composer).toBeVisible();
    await expect(
      composer.getByText("Applied to draft.", { exact: true })
    ).toBeVisible();
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(page.locator(".flows-pane-grid")).not.toHaveClass(
      /flows-pane-grid-sidebar-collapsed/
    );
    await expect(page.getByTestId("flow-problems")).toHaveText("0 problems");
    await expect
      .poll(() => savedNodeIds(getFlow().draft_graph))
      .toEqual([
        "agent-1",
        "end",
        "label-attention",
        "label-pr",
        "notify-ops",
        "start",
      ]);
    // The patch was laid out as it was drawn: the error path runs left to right.
    expect(
      strictlyIncreasing(
        savedXs(getFlow().draft_graph, [
          "agent-1",
          "notify-ops",
          "label-attention",
          "end",
        ])
      )
    ).toBe(true);

    // Accept is one step: a single undo takes the whole patch back out.
    const menu = await openCanvasMenu(page);
    await menu.getByTestId("flow-context-undo").click();
    await expect(
      page.locator('.react-flow__node[data-id="notify-ops"]')
    ).toHaveCount(0);
    await expect(
      page.locator('.react-flow__node[data-id="label-attention"]')
    ).toHaveCount(0);
    await expect
      .poll(() => savedNodeIds(getFlow().draft_graph))
      .toEqual(["agent-1", "end", "label-pr", "start"]);
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");
  });

  test("clears a preview when a refinement restores the original draft", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    await stubAssistantTurns(page, [
      { summary: "Add a failure notification.", graph: notifyPatchGraph },
      { summary: "Removed the proposed changes.", graph: patchDraftGraph },
    ]);
    await page.goto("/alex/automations/flow-1");
    await askAssistant(page, "Preview a failure notification.");
    const refine = page.getByTestId("flow-assistant-refine");
    await refine.fill("Remove all the proposed changes.");
    await refine.press("Enter");
    await expect(page.getByTestId("flow-assistant-reply").last()).toHaveText(
      "Removed the proposed changes."
    );
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(page.getByTestId("flow-assistant-accept")).toHaveCount(0);
    await expect(canvasNode(page, "notify-ops")).toHaveCount(0);
    expect(getFlow().draft_graph).toEqual(patchDraftGraph);
  });

  test("shows the old and new settings and keeps the diff while answering a question", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    await stubAssistantTurns(page, [
      {
        summary: "Replace the label step with a review comment.",
        graph: versionOneGraph,
      },
      { summary: "This posts the review summary as a comment.", graph: null },
      { summary: "Use the reviewed changes.", action: "apply", graph: null },
    ]);
    await page.goto("/alex/automations/flow-1");
    await askAssistant(
      page,
      "Use the previous reviewer settings and post its summary."
    );
    const diff = page.getByRole("list", { name: "Proposed changes" });
    await expect(
      diff.getByText('− "NEXTJS-REVIEWER"', { exact: true })
    ).toBeVisible();
    await expect(
      diff.getByText('+ "NEXTJS-REVIEWER (strict)"', { exact: true })
    ).toBeVisible();
    await expect(diff).toContainText("Remove Label reviewed PRs");
    await expect(diff).toContainText("Disconnect Label reviewed PRs → Done");
    await page
      .getByTestId("flow-assistant-refine")
      .fill("What does the new step do?");
    await page.getByTestId("flow-assistant-refine").press("Enter");
    await expect(page.getByTestId("flow-assistant-reply").last()).toHaveText(
      "This posts the review summary as a comment."
    );
    await expect(diff).toBeVisible();
    await expect(page.getByTestId("flow-assistant-accept")).toBeEnabled();
    const followUp = page.getByTestId("flow-assistant-refine");
    await followUp.fill("Go ahead with the proposal.");
    await followUp.press("Enter");
    await expect(page.getByTestId("flow-assistant-accept")).toHaveCount(0);
    await expect
      .poll(() => savedNodeIds(getFlow().draft_graph))
      .toContain("post-summary");
    await expect(page.getByText("View applied changes")).toBeVisible();
  });

  test("should tune a proposed node in its inspector before accepting", async ({
    page,
  }) => {
    await setupPatchEditor(page, "light");
    await stubAssistantTurns(page, [
      { summary: "Notify #ops on failure.", graph: notifyPatchGraph },
    ]);
    await page.goto("/alex/automations/flow-1");
    // ⌘I typed into another field stays with that field.
    const nameField = page.locator("#flow-inspector-name");
    await nameField.press("ControlOrMeta+i");
    await expect(nameField).toBeFocused();
    await expect(page.getByTestId("flow-assistant-input")).not.toBeFocused();
    await askAssistant(page, "Post to #ops when the review fails.");

    await page.getByTestId("flow-patch-change-notify-ops").click();
    await expect(page.getByTestId("flows-inspector-header")).toContainText(
      "Proposed · Action"
    );
    const message = page.getByTestId("flow-action-slack-message");
    await message.fill("Review failed on {{trigger.pr_url}}");
    // Tuning edits the proposal: the draft does not change until Accept.
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");

    await page.getByTestId("flow-assistant-accept").click();
    await canvasNode(page, "notify-ops").click();
    await expect(page.getByTestId("flows-inspector-header")).not.toContainText(
      "Proposed"
    );
    await expect(page.getByTestId("flow-action-slack-message")).toHaveValue(
      "Review failed on {{trigger.pr_url}}"
    );
  });

  test("should remove the ghosts on Discard and iterate on the patch with Refine", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    const requests = await stubAssistantTurns(page, [
      { summary: "Notify #ops on failure.", graph: notifyPatchGraph },
      {
        summary: "Summarize the failure first, then notify #ops with it.",
        graph: refinedPatchGraph,
      },
    ]);
    await page.goto("/alex/automations/flow-1");

    await askAssistant(page, "Post to #ops when the review fails.");
    await page.getByTestId("flow-assistant-discard").click();
    await expect(
      page.locator('.react-flow__node[data-id="notify-ops"]')
    ).toHaveCount(0);
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(page.getByTestId("flow-assistant-composer")).toHaveAttribute(
      "data-state",
      "idle"
    );
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");
    // The collapsed composer keeps the canvas gutter from the zoom pill.
    await expect.poll(() => zoomPillClearance(page)).toBeGreaterThanOrEqual(0);

    const input = page.getByTestId("flow-assistant-input");
    await input.fill("Post to #ops when the review fails.");
    await input.press("Enter");
    const refine = page.getByTestId("flow-assistant-refine");
    // Escape clears a half-typed refinement without losing the patch.
    await refine.fill("only on build errors");
    await refine.press("Escape");
    await expect(refine).toHaveValue("");
    await expect(page.getByTestId("flow-assistant-composer")).toHaveAttribute(
      "data-state",
      "pending"
    );
    await refine.fill("Summarize the failure before posting.");
    await refine.press("Enter");

    await expect(canvasNode(page, "triage-failure")).toHaveAttribute(
      "data-variant",
      "ghost"
    );
    await expect(page.getByTestId("flow-assistant-request")).toContainText(
      "Summarize the failure before posting."
    );
    await expect(page.getByTestId("flow-assistant-patch-chips")).toContainText(
      "+3 nodes"
    );
    // One more agent at the draft's $0.02 per agent run.
    await expect(page.getByTestId("flow-assistant-cost-delta")).toHaveText(
      "~+$0.02 / run"
    );
    // The discarded proposal and the next two turns stay in one conversation.
    expect(requests).toHaveLength(3);
    expect(
      requests[2]?.messages.filter((message) => message.role === "user")
    ).toHaveLength(3);
    expect(requests[2]?.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          parts: [{ type: "text", text: "Proposal discarded." }],
        }),
      ])
    );
  });

  test("should diff a published version against the draft with the same ghosts, and restore it", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "label-pr")).toBeVisible();
    // An edit made before the diff is what ⌘Z would otherwise undo.
    const startBox = await canvasNode(page, "start").boundingBox();
    if (!startBox) throw new Error("start is not on the canvas");
    const startBefore = await nodeTransform(page, "start");
    await page.mouse.move(startBox.x + 40, startBox.y + 12);
    await page.mouse.down();
    await page.mouse.move(startBox.x + 40, startBox.y + 92, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(() => nodeTransform(page, "start"))
      .not.toEqual(startBefore);
    const startMoved = await nodeTransform(page, "start");

    await page.getByTestId("flow-version-menu").click();
    await expect(page.getByTestId("flow-version-list")).toContainText("v2Live");
    await page.getByTestId("flow-version-1").click();

    await expect(canvasNode(page, "post-summary")).toHaveAttribute(
      "data-variant",
      "ghost"
    );
    await expect(canvasNode(page, "label-pr")).toHaveAttribute(
      "data-variant",
      "removed"
    );
    await expect(canvasNode(page, "agent-1")).toHaveAttribute(
      "data-variant",
      "changed"
    );
    await expect(canvasNode(page, "agent-1")).toContainText(
      "NEXTJS-REVIEWER (strict)"
    );
    await expect(page.getByTestId("flow-patch-review")).toContainText(
      "v1 vs draft"
    );
    await expect(
      page.getByTestId("flow-patch-change-post-summary")
    ).toContainText("Brings back Post review summary");
    await expect(page.getByTestId("flow-patch-change-label-pr")).toContainText(
      "Drops Label reviewed PRs"
    );
    // The diff is read-only: unchanged draft nodes can't be selected (and so
    // edited) or dragged while it is on screen.
    const startNode = page.locator('.react-flow__node[data-id="start"]');
    await expect(startNode).not.toHaveClass(/\bselectable\b/);
    await expect(startNode).not.toHaveClass(/\bdraggable\b/);
    // Nor from the palette strip or the keyboard.
    await expect(
      page
        .locator('[data-testid="flow-node-library"] button[aria-label^="Add "]')
        .first()
    ).toBeDisabled();
    await page
      .locator(".react-flow__pane")
      .click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await expect(canvasNode(page, "agent-1")).toBeVisible();
    // Nor from the header, nor by undoing.
    await expect(page.getByTestId("flow-layout-menu")).toBeDisabled();
    await page.keyboard.press("ControlOrMeta+z");
    expect(await nodeTransform(page, "start")).toEqual(startMoved);
    await page.keyboard.press("ControlOrMeta+i");
    await expect(page.getByTestId("flow-assistant-input")).not.toBeFocused();
    await expect(page.getByTestId("flow-run-test-button")).toBeDisabled();
    await expect(page.getByTestId("flows-inspector-node")).toHaveCount(0);
    await expect(page.getByTestId("flow-patch-review")).toBeVisible();
    const nameInput = page.getByTestId("flow-name-input");
    const savedName = await nameInput.inputValue();
    await nameInput.focus();
    await page.keyboard.type(" renamed");
    await expect(nameInput).toHaveValue(savedName);
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");

    await page.getByTestId("flow-version-restore").click();
    await expect(canvasNode(page, "post-summary")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expect(
      page.locator('.react-flow__node[data-id="label-pr"]')
    ).toHaveCount(0);
    await expect(canvasNode(page, "agent-1")).toContainText(
      "NEXTJS-REVIEWER (strict)"
    );
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect
      .poll(() => savedNodeIds(getFlow().draft_graph))
      .toEqual(["agent-1", "end", "post-summary", "start"]);

    // The positive control for the ⌘Z above: from the same pane focus, undo
    // works again once the diff is gone. The first ⌘Z takes the restore back,
    // the next one the drag made before the diff.
    await page
      .locator(".react-flow__pane")
      .click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("ControlOrMeta+z");
    await expect(canvasNode(page, "label-pr")).toBeVisible();
    await expect.poll(() => nodeTransform(page, "start")).toEqual(startMoved);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => nodeTransform(page, "start")).toEqual(startBefore);
  });

  test("should close a version diff when the editor switches to another automation", async ({
    page,
  }) => {
    const { getOtherFlow } = await setupPatchEditor(page, "light");
    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-version-menu").click();
    await page.getByTestId("flow-version-1").click();
    await expect(page.getByTestId("flow-patch-review")).toContainText(
      "v1 vs draft"
    );

    await page.getByTestId("flow-switcher").click();
    await page.getByRole("menuitem", { name: "Nightly triage" }).click();
    await expect(page.getByTestId("flow-name-input")).toHaveValue(
      "Nightly triage"
    );

    // flow-1's v1 is not drawn over, or restorable into, another automation.
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(page.getByTestId("flow-version-restore")).toHaveCount(0);
    await expect(canvasNode(page, "label-pr")).toHaveAttribute(
      "data-variant",
      "default"
    );
    expect(savedNodeIds(getOtherFlow().draft_graph)).toEqual([
      "agent-1",
      "end",
      "label-pr",
      "start",
    ]);
  });
});
