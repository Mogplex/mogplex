import { openCanvasMenu } from "./helpers/flows-canvas-menu";
import { expect, test, type Page } from "@playwright/test";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";
import {
  buildFailedRunDetail,
  buildSucceededRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

// start -> Reviewer A -> Reviewer B -> end; the failed run stops in Reviewer B.
const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"] .flows-node-card`);
const canvasEdge = (page: Page, id: string) =>
  page.getByTestId(`flow-edge-${id}`);

async function openEditor(page: Page, path = "/alex/automations/flow-1") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expect(canvasNode(page, "agent-a")).toBeVisible();
}

/** The first and last nodes sit wholly inside the canvas pane. */
async function expectGraphInsidePane(page: Page) {
  await expect
    .poll(async () => {
      const pane = await page.locator(".react-flow").boundingBox();
      if (!pane) return [];
      const outside: string[] = [];
      for (const id of ["start", "end"]) {
        const box = await canvasNode(page, id).boundingBox();
        const inside =
          box !== null &&
          box.x >= pane.x &&
          box.y >= pane.y &&
          box.x + box.width <= pane.x + pane.width &&
          box.y + box.height <= pane.y + pane.height;
        if (!inside) outside.push(id);
      }
      return outside;
    })
    .toEqual([]);
}

async function pickRunFromStrip(page: Page, runId: string) {
  await page.getByRole("button", { name: "Expand runs" }).click();
  await page.getByTestId(`flow-runs-strip-run-${runId}`).click();
}

/** A node's position in flow coordinates, read from React Flow's transform. */
async function nodeFlowPosition(page: Page, id: string) {
  return page
    .locator(`.react-flow__node[data-id="${id}"]`)
    .evaluate((node) => (node as HTMLElement).style.transform);
}

/** Drags a node by a screen offset and returns its new flow position. */
async function dragNode(page: Page, id: string, dx: number, dy: number) {
  const before = await nodeFlowPosition(page, id);
  const box = await canvasNode(page, id).boundingBox();
  if (!box) throw new Error(`${id} is not on the canvas`);
  await page.mouse.move(box.x + 40, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 40 + dx, box.y + 12 + dy, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => nodeFlowPosition(page, id)).not.toEqual(before);
  return nodeFlowPosition(page, id);
}

test.describe("Run replay", () => {
  test.beforeEach(async ({ page }) => {
    await stubFlowsPage(page);
    await stubReplayRuns(page, [
      buildFailedRunDetail(),
      buildSucceededRunDetail(),
    ]);
  });

  test("picking a failed run turns the canvas into that run", async ({
    page,
  }) => {
    await openEditor(page);
    await pickRunFromStrip(page, "job-failed");

    const banner = page.getByTestId("flow-replay-banner");
    await expect(banner).toContainText("failed at Reviewer B");
    // The run's start time is a 24-hour clock, not the locale's "3:09 PM".
    await expect(page.getByTestId("flow-replay-clock")).toHaveText(
      /^\d{2}:\d{2}$/
    );
    await expect(page).toHaveURL(
      /\/alex\/automations\/flow-1\/runs\/job-failed$/
    );
    await expect(page.getByTestId("flows-runs-tab")).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await expect(canvasNode(page, "start")).toHaveAttribute(
      "data-variant",
      "done"
    );
    await expect(canvasNode(page, "agent-a")).toHaveAttribute(
      "data-variant",
      "done"
    );
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-variant",
      "fail"
    );
    await expect(canvasNode(page, "end")).toHaveAttribute(
      "data-variant",
      "skip"
    );
    await expect(canvasNode(page, "agent-b")).toContainText(
      "exit 1 · harness exited 1"
    );
    await expect(canvasEdge(page, "edge-1")).toHaveAttribute(
      "data-replay",
      "taken"
    );
    await expect(canvasEdge(page, "edge-2")).toHaveAttribute(
      "data-replay",
      "taken"
    );
    await expect(canvasEdge(page, "edge-3")).toHaveAttribute(
      "data-replay",
      "untaken"
    );
    await expect(
      page.getByTestId("flow-replay-missing-handler-agent-b")
    ).toBeVisible();
    // Its dashed ring is the outline, so keyboard focus draws a ring of its own.
    const addHandler = page.getByTestId("flow-add-error-handler-agent-b");
    const ringAtRest = await addHandler.evaluate(
      (button) => getComputedStyle(button).boxShadow
    );
    await page.keyboard.press("Shift");
    await addHandler.focus();
    await expect
      .poll(() =>
        addHandler.evaluate((button) => getComputedStyle(button).boxShadow)
      )
      .not.toBe(ringAtRest);
    await expect(page.getByTestId("flow-problems")).toHaveText(/1 problem/);

    // The failing node is selected and the inspector opens on This run.
    const thisRun = page.getByTestId("flows-inspector-this-run");
    await expect(page.getByRole("tab", { name: "This run" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(thisRun).toContainText("failed · exit 1");
    await expect(thisRun.getByTestId("flows-inspector-run-error")).toHaveText(
      "harness exited 1"
    );
    await expect(thisRun).toContainText("46s");
    await expect(thisRun).toContainText("41.2k in · 6.8k out");
    await expect(thisRun).toContainText("$0.11");
    await expect(thisRun).toContainText("automation/preview-7f3a");
    await expect(
      thisRun.getByRole("link", { name: /sbx_9k2f/ })
    ).toHaveAttribute(
      "href",
      "/alex/observability?repo_id=repo-1&sandbox_record_id=sbx-rec-1"
    );
    await expect(thisRun.getByTestId("flows-inspector-tool-call")).toHaveCount(
      3
    );

    // The node's settings stay one tab away.
    await page.getByRole("tab", { name: "Config" }).click();
    await expect(
      page.getByRole("radiogroup", { name: "On error" })
    ).toBeVisible();
  });

  test("Retry run requeues the run, and its sandbox is linked from Details", async ({
    page,
  }) => {
    const requeued: string[] = [];
    await page.route("**/api/observability/jobs/*/requeue", async (route) => {
      requeued.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ jobRunId: "job-new" }),
      });
    });
    await openEditor(page, "/alex/automations/flow-1/runs/job-failed");

    // The pill carries Retry run, Details and exit; the sandbox is in Details.
    const banner = page.getByTestId("flow-replay-banner");
    await expect(banner.getByRole("link")).toHaveCount(0);
    await banner.getByTestId("flow-replay-details").click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("link", { name: /Open sandbox/ })
    ).toHaveAttribute(
      "href",
      "/alex/observability?repo_id=repo-1&sandbox_record_id=sbx-rec-1"
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await banner.getByRole("button", { name: "Retry run" }).click();
    await expect
      .poll(() => requeued)
      .toEqual([
        expect.stringContaining("/api/observability/jobs/job-failed/requeue"),
      ]);
  });

  test("the scrubber moves the canvas through the run's steps", async ({
    page,
  }) => {
    await openEditor(page, "/alex/automations/flow-1/runs/job-failed");

    const drawer = page.getByTestId("flow-replay-drawer");
    await drawer.getByRole("tab", { name: "Steps" }).click();
    const scrubber = drawer.getByRole("slider", { name: "Replay position" });
    await expect(scrubber).toHaveAttribute("aria-valuetext", /Step 3 of 3/);
    await expect(drawer.getByTestId("flow-replay-step-agent-b")).toContainText(
      "harness exited 1"
    );

    await scrubber.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(scrubber).toHaveAttribute(
      "aria-valuetext",
      /Step 2 of 3 · Reviewer A/
    );
    await expect(canvasNode(page, "agent-a")).toHaveAttribute(
      "data-variant",
      "done"
    );
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-variant",
      "skip"
    );
    await expect(canvasNode(page, "agent-b")).toContainText("not run yet");
    await expect(canvasEdge(page, "edge-2")).toHaveAttribute(
      "data-replay",
      "untaken"
    );

    // The board's drawer: 232px tall, and a neutral bar where the step under
    // the cursor is filled and every other step is a hairline well, whatever
    // its status.
    await expect(drawer).toHaveAttribute("data-expanded", "true");
    expect(Math.round((await drawer.boundingBox())!.height)).toBe(232);
    const fills = await drawer
      .getByTestId("flow-replay-scrubber-segment")
      .evaluateAll((segments) =>
        segments.map((segment) => getComputedStyle(segment).backgroundColor)
      );
    expect(fills).toHaveLength(3);
    expect(fills[2]).toBe(fills[0]);
    expect(fills[1]).not.toBe(fills[0]);

    await drawer.getByRole("tab", { name: "Logs" }).click();
    const logs = drawer.getByTestId("flow-replay-logs");
    await expect(logs).toContainText("Reviewer A finished");
    await expect(logs).not.toContainText("Command failed with exit code 1.");
    await scrubber.focus();
    await page.keyboard.press("End");
    await expect(logs).toContainText("Command failed with exit code 1.");

    await drawer.getByRole("tab", { name: "Output" }).click();
    await expect(drawer.getByTestId("flow-replay-output")).toContainText(
      "harness exited 1"
    );
  });

  test("a run link opens straight into replay and Esc returns to the same draft", async ({
    page,
  }) => {
    await openEditor(page);
    await page.getByTestId("flow-library-add-delay").click();
    await expect(page.locator(".react-flow__node")).toHaveCount(5);

    await pickRunFromStrip(page, "job-ok");
    const banner = page.getByTestId("flow-replay-banner");
    await expect(banner).toContainText("succeeded");
    await expect(
      banner.getByRole("button", { name: "Retry run" })
    ).toBeDisabled();
    for (const id of ["start", "agent-a", "agent-b", "end"]) {
      await expect(canvasNode(page, id)).toHaveAttribute(
        "data-variant",
        "done"
      );
    }

    await page.keyboard.press("Escape");
    await expect(banner).toHaveCount(0);
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
    await expect(page.getByRole("tab", { name: "Canvas" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.locator(".react-flow__node")).toHaveCount(5);
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-variant",
      "default"
    );
    await expectGraphInsidePane(page);

    // The deep link lands in the replay; picking Canvas leaves it.
    await page.goto("/alex/automations/flow-1/runs/job-failed");
    await expect(page.getByTestId("flow-replay-banner")).toContainText(
      "failed at Reviewer B"
    );
    await page.getByRole("tab", { name: "Canvas" }).click();
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);
    await expectGraphInsidePane(page);
  });

  test("undo waits for the replay to end", async ({ page }) => {
    await openEditor(page);
    // An edit made before the replay is what ⌘Z would otherwise undo.
    const moved = await dragNode(page, "agent-a", 0, 120);
    await pickRunFromStrip(page, "job-failed");
    await expect(page.getByTestId("flow-replay-banner")).toBeVisible();

    await page.keyboard.press("ControlOrMeta+z");
    expect(await nodeFlowPosition(page, "agent-a")).toEqual(moved);

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(() => nodeFlowPosition(page, "agent-a"))
      .not.toEqual(moved);
  });

  test("the draft is read-only while a run is replayed", async ({ page }) => {
    await openEditor(page, "/alex/automations/flow-1/runs/job-failed");
    // The mockup opens the inspector on the failed node, so it is selected.
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-selected",
      "true"
    );
    const before = await canvasNode(page, "agent-b").boundingBox();
    if (!before) throw new Error("agent-b is not on the canvas");

    await canvasNode(page, "agent-b").click();
    await page.keyboard.press("Delete");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.mouse.move(before.x + 20, before.y + 10);
    await page.mouse.down();
    await page.mouse.move(before.x + 160, before.y + 120, { steps: 8 });
    await page.mouse.up();
    await canvasNode(page, "agent-b").click({ button: "right" });
    // The library stays open beside the replay, with every row disabled.
    await expect(page.getByPlaceholder("Search nodes…")).toBeVisible();
    await expect(page.getByTestId("flow-library-add-agent")).toBeDisabled();

    await expect(page.locator(".react-flow__node")).toHaveCount(4);
    await expect(page.getByTestId("flow-context-menu")).toHaveCount(0);
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-variant",
      "fail"
    );
    expect(await canvasNode(page, "agent-b").boundingBox()).toEqual(before);
    await expect(page.getByTestId("flow-layout-menu")).toBeDisabled();
    await expect(page.getByTestId("flow-assistant-toggle")).toBeDisabled();
    await page.getByRole("tab", { name: "Config" }).click();
    await expect(page.getByTestId("flows-inspector-read-only")).toBeVisible();
    const onError = page.getByRole("radiogroup", { name: "On error" });
    await expect(onError.getByRole("radio").first()).toBeDisabled();

    // Adding the missing handler is an edit: it leaves the replay first.
    await page.getByTestId("flow-add-error-handler-agent-b").click();
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await expect(page.getByTestId("flow-context-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".react-flow__node")).toHaveCount(4);
    const menu = await openCanvasMenu(page);
    await expect(menu.getByTestId("flow-context-undo")).toBeDisabled();
  });

  test("the inspector's node actions and the header's trigger shortcuts wait for the replay to end", async ({
    page,
  }) => {
    await openEditor(page, "/alex/automations/flow-1/runs/job-failed");
    await expect(canvasNode(page, "agent-b")).toHaveAttribute(
      "data-selected",
      "true"
    );
    const nodeActions = page.getByTestId("flows-inspector-node-actions");
    await expect(nodeActions).toBeDisabled();
    await expect(nodeActions).toHaveAttribute(
      "title",
      "Read-only while a run is replayed."
    );
    await expect(page.getByTestId("flow-run-test-button")).toBeDisabled();
    await page.getByTestId("flow-switcher").click();
    await expect(page.getByTestId("flow-trigger-setup-button")).toHaveAttribute(
      "data-disabled",
      ""
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-switcher-menu")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
    await canvasNode(page, "agent-b").click();
    await expect(nodeActions).toBeEnabled();
    await expect(page.getByTestId("flow-run-test-button")).toBeEnabled();
    await nodeActions.click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(5);
  });

  test("an open assistant waits for the replay to end", async ({ page }) => {
    await openEditor(page);
    await page.getByTestId("flow-assistant-toggle").click();
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();

    await pickRunFromStrip(page, "job-failed");
    await expect(page.getByTestId("flow-replay-banner")).toBeVisible();
    await expect(page.getByTestId("flow-assistant-composer")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();
  });

  test("picking runs and leaving the replay add no history entries", async ({
    page,
  }) => {
    await openEditor(page);
    const entries = await page.evaluate(() => window.history.length);

    await pickRunFromStrip(page, "job-failed");
    await expect(page).toHaveURL(/\/flow-1\/runs\/job-failed$/);
    await page.getByTestId("flow-replay-run-job-ok").click();
    await expect(page).toHaveURL(/\/flow-1\/runs\/job-ok$/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/alex\/automations\/flow-1$/);

    expect(await page.evaluate(() => window.history.length)).toBe(entries);
  });
});
