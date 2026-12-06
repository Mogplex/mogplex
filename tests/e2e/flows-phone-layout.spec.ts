import { expect, test, type Page } from "@playwright/test";
import {
  notifyPatchGraph,
  setupPatchEditor,
  stubAssistantTurns,
} from "./helpers/flows-assistant-patch-fixtures";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";
import {
  buildFailedRunDetail,
  stubReplayRuns,
} from "./helpers/flows-run-replay-fixtures";

// Board option A: on a phone the editor is a read-only canvas that pans and
// zooms, the inspector is a bottom sheet with the assistant pinned at its
// foot, and a replay is a node list over a steps sheet. It applies wherever
// the shell is compact (below 1024px), so a tablet gets it too.
const COMPACT_WIDTHS = [390, 900] as const;

const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);

async function openOnPhone(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await stubFlowsPage(page);
  await stubReplayRuns(page, [buildFailedRunDetail()]);
  await page.goto(path);
  await expect(page.locator(".flows-pane")).toHaveClass(/flows-pane-phone/);
}

async function expectNoSidewaysPan(page: Page) {
  const content = await page
    .locator(".app-shell-content")
    .evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
  expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth);
}

for (const width of COMPACT_WIDTHS) {
  test.describe(`Automation editor on a compact screen (${width}px)`, () => {
    test("the canvas is read-only at 60%, with a header row that fits the screen", async ({
      page,
    }) => {
      await openOnPhone(page, "/alex/automations/flow-1", width);
      await expect(canvasNode(page, "agent-a")).toBeVisible();

      await expectNoSidewaysPan(page);
      await expect(page.getByTestId("flow-node-library")).toHaveCount(0);
      await expect(page.getByTestId("flow-header-actions")).toHaveCount(0);
      await expect(page.getByTestId("flow-editor-header")).toHaveCSS(
        "height",
        "48px"
      );
      await expect(page.getByTestId("flow-version-menu")).toBeVisible();
      await expect(page.getByTestId("flows-runs-tab")).toBeVisible();

      // The top bar names the automation and carries Publish in the
      // avatar's place, inside the screen.
      const chrome = page.locator(".app-chrome");
      await expect
        .soft(chrome.locator(".app-chrome-title"))
        .toHaveText("Review Flow");
      await expect.soft(chrome.locator(".app-avatar")).toBeHidden();
      const publish = chrome
        .locator(".app-chrome-action")
        .getByTestId("flow-publish-button");
      await expect(publish).toBeVisible();
      const publishBox = await publish.boundingBox();
      expect(publishBox!.x + publishBox!.width).toBeLessThanOrEqual(width);

      // No status bar under the editor: the pane runs to the screen's foot.
      await expect.soft(page.locator(".app-statusbar")).toHaveCount(0);
      const pane = await page.locator(".flows-pane").boundingBox();
      expect.soft(pane!.y + pane!.height).toBeGreaterThanOrEqual(844 - 1);

      await expect(page.getByTestId("flow-phone-read-only")).toHaveText(
        "Read-only on a phone"
      );
      await expect(
        page.getByTestId("flow-phone-zoom").getByRole("button", {
          name: "Reset zoom to 60%",
        })
      ).toHaveText("60%");
      await expect(page.locator(".react-flow__controls")).toHaveCount(0);
      await expect(page.locator(".react-flow__minimap")).toHaveCount(0);
      // Nodes cannot be dragged or wired on a phone.
      await expect(canvasNode(page, "agent-a")).not.toHaveClass(/draggable/);
    });

    test("leaving the editor gives the top bar and status bar back to the list", async ({
      page,
    }) => {
      await openOnPhone(page, "/alex/automations/flow-1", width);
      const title = page.locator(".app-chrome-title");
      await expect(title).toHaveText("Review Flow");
      // The title follows the draft name as it is typed.
      await page.keyboard.press("ControlOrMeta+i");
      const sheet = page.getByTestId("flows-right-sheet");
      await expect(sheet).toHaveAttribute("data-state", "open");
      await sheet.getByRole("textbox", { name: "Name" }).fill("Review Flow v2");
      await expect.soft(title).toHaveText("Review Flow v2");
      await page.keyboard.press("Escape");

      // In-app navigation, so the editor unmounts and its chrome cleans up.
      await page.getByRole("button", { name: "Open navigation" }).click();
      await page
        .locator(".app-nav-sheet")
        .getByRole("link", { name: "Automations", exact: true })
        .click();
      await expect(page.getByTestId("automations-list")).toBeVisible();
      await expect
        .soft(page.locator(".app-chrome-title"))
        .toHaveText("Automations");
      await expect
        .soft(page.locator(".app-chrome").getByTestId("flow-publish-button"))
        .toHaveCount(0);
      await expect.soft(page.locator(".app-statusbar")).toHaveCount(1);
    });

    test("a node opens a 420px bottom sheet whose X closes it", async ({
      page,
    }) => {
      await openOnPhone(page, "/alex/automations/flow-1", width);
      const sheet = page.getByTestId("flows-right-sheet");
      await expect(sheet).toHaveAttribute("data-state", "closed");

      await canvasNode(page, "agent-a").click();
      await expect(sheet).toHaveAttribute("data-state", "open");
      await expect(sheet).toHaveCSS("height", "420px");
      const sheetBox = await sheet.boundingBox();
      expect(sheetBox!.x).toBe(0);
      expect(sheetBox!.width).toBe(width);
      // No backdrop: another node can be tapped while the sheet is open.
      await expect(page.locator(".flows-inspector-backdrop")).toHaveCount(0);
      await expect(sheet.getByTestId("flows-inspector-title")).toHaveText(
        "Reviewer A"
      );
      // The assistant is pinned at the sheet's foot.
      await expect(
        sheet.getByTestId("flow-assistant-composer")
      ).toHaveAttribute("data-variant", "sheet");
      await expect(sheet.getByTestId("flow-assistant-input")).not.toBeFocused();

      await sheet.getByRole("button", { name: "Close inspector" }).click();
      await expect(sheet).toHaveAttribute("data-state", "closed");
      await expect(sheet.getByTestId("flows-inspector-kicker")).toHaveText(
        "Automation"
      );
    });
  });

  test.describe(`Run replay on a compact screen (${width}px)`, () => {
    test("shows the run as a node list over a steps sheet, with details one tap away", async ({
      page,
    }) => {
      await openOnPhone(
        page,
        "/alex/automations/flow-1/runs/job-failed",
        width
      );

      const banner = page.getByTestId("flow-replay-banner");
      await expect(banner).toHaveAttribute("data-variant", "phone");
      await expect(banner).toHaveCSS("height", "44px");
      const bannerBox = await banner.boundingBox();
      expect(bannerBox!.width).toBe(width);
      await expect(banner).toContainText("failed at Reviewer B");
      await expect(
        banner.getByRole("button", { name: "Retry run" })
      ).toBeVisible();
      await expectNoSidewaysPan(page);

      // The inspector waits for a tap; the failed node leads the eye instead.
      await expect(page.getByTestId("flows-right-sheet")).toHaveAttribute(
        "data-state",
        "closed"
      );
      const list = page.getByTestId("flow-replay-node-list");
      await expect(list).toContainText("3 ran · 1 skipped");
      await expect(
        page.getByTestId("flow-replay-node-agent-b")
      ).toHaveAttribute("aria-current", "true");
      await expect(page.getByTestId("flow-replay-node-end")).toContainText(
        "End · skipped"
      );

      const drawer = page.getByTestId("flow-replay-drawer");
      await expect(drawer).toHaveAttribute("data-variant", "sheet");
      await expect(drawer.getByRole("tab")).toHaveText([
        "Steps",
        "Logs",
        "Output",
      ]);
      await expect(drawer.getByRole("tab", { name: "Steps" })).toHaveAttribute(
        "aria-selected",
        "true"
      );

      // The grab handle folds the sheet to its tabs and opens it again.
      await drawer
        .getByRole("button", { name: "Collapse runs drawer" })
        .click();
      await expect(drawer).toHaveAttribute("data-expanded", "false");
      await drawer.getByRole("button", { name: "Expand runs drawer" }).click();
      await expect(drawer).toHaveAttribute("data-expanded", "true");

      // Details open from the banner title.
      await page.getByTestId("flow-replay-details").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();

      // A row opens that node in the inspector sheet, on This run.
      await page.getByTestId("flow-replay-node-agent-b").click();
      const sheet = page.getByTestId("flows-right-sheet");
      await expect(sheet).toHaveAttribute("data-state", "open");
      await expect(
        sheet.getByRole("tab", { name: "This run" })
      ).toHaveAttribute("aria-selected", "true");
    });
  });
}

test("a phone editor route hides the status bar from its first frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubFlowsPage(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Hold the list and the automation itself, so the editor stays loading.
  await page.route(/\/api\/flows(\/flow-1)?(\?.*)?$/, async (route) => {
    await held;
    await route.fallback();
  });
  try {
    await page.goto("/alex/automations/flow-1");
    // Still loading: no editor yet, but the route is already full screen.
    await expect(page.getByTestId("flow-editor-placeholder")).toContainText(
      "Loading automation"
    );
    await expect(page.locator(".app-statusbar")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(canvasNode(page, "agent-a")).toBeVisible();
  await expect(page.locator(".app-statusbar")).toHaveCount(0);

  // A link to an automation that does not exist is a page, not an editor.
  await page.goto("/alex/automations/flow-missing");
  await expect(page.getByTestId("flow-editor-placeholder")).toContainText(
    "does not exist"
  );
  await expect(page.locator(".app-statusbar")).toHaveCount(1);
});

test("from 1024px the editor keeps its desktop layout", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await stubFlowsPage(page);
  await page.goto("/alex/automations/flow-1");
  await expect(canvasNode(page, "agent-a")).toBeVisible();
  await expect(page.locator(".flows-pane")).not.toHaveClass(/flows-pane-phone/);
  await expect(page.getByTestId("flow-node-library")).toBeVisible();
  await expect(page.getByTestId("flow-header-actions")).toBeVisible();
});

test("leaving a replay on a phone keeps the 60% placement", async ({
  page,
}) => {
  await openOnPhone(page, "/alex/automations/flow-1/runs/job-failed", 390);
  await expect(page.getByTestId("flow-replay-banner")).toBeVisible();

  // Canvas in the header leaves the replay; the graph does not fit 390px,
  // so a desktop fit would shrink it below 60%.
  await page.getByTestId("flows-canvas-tab").click();
  await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
  await expect(canvasNode(page, "agent-a")).toBeVisible();
  await expect(
    page.getByTestId("flow-phone-zoom").getByRole("button", {
      name: "Reset zoom to 60%",
    })
  ).toHaveText("60%");
});

test("a run opened from the Runs view also leaves the graph at 60%", async ({
  page,
}) => {
  await openOnPhone(page, "/alex/automations/flow-1", 390);
  const zoom = page.getByTestId("flow-phone-zoom");
  const zoomValue = zoom.getByRole("button", { name: "Reset zoom to 60%" });
  await expect(zoomValue).toHaveText("60%");
  await zoom.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoomValue).not.toHaveText("60%");

  await page.getByTestId("flows-runs-tab").click();
  await page.getByTestId("flow-run-card-job-failed").click();
  await expect(page.getByTestId("flow-replay-banner")).toBeVisible();
  await page.getByTestId("flows-canvas-tab").click();
  await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
  await expect(zoomValue).toHaveText("60%");
});

test("leaving a replay through Runs still centres a graph that fits", async ({
  page,
}) => {
  // At 1000px the phone layout applies and the fixture graph fits, so the
  // placement centres it. Leaving a replay through Runs used to place it
  // while the canvas was hidden, against a width of 0, which left-aligns it.
  await openOnPhone(page, "/alex/automations/flow-1", 1000);
  await expect(canvasNode(page, "agent-a")).toBeVisible();
  const placed = await canvasNode(page, "agent-a").boundingBox();

  await page.goto("/alex/automations/flow-1/runs/job-failed");
  await expect(page.getByTestId("flow-replay-banner")).toBeVisible();
  await page.getByTestId("flows-runs-tab").click();
  await expect(page.getByTestId("flow-replay-banner")).toHaveCount(0);
  await page.getByTestId("flows-canvas-tab").click();
  await expect
    .poll(async () => (await canvasNode(page, "agent-a").boundingBox())?.x)
    .toBeCloseTo(placed?.x ?? Number.NaN, 0);
});

test("the closed sheet keeps its controls out of the tab order", async ({
  page,
}) => {
  await openOnPhone(page, "/alex/automations/flow-1", 390);
  const sheet = page.getByTestId("flows-right-sheet");
  await expect(sheet).toHaveAttribute("data-state", "closed");
  await expect(sheet).toHaveAttribute("inert", "");
  // Tabbing from the canvas never lands inside the closed sheet.
  await page
    .getByTestId("flow-phone-zoom")
    .getByRole("button", { name: "Zoom in" })
    .focus();
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press("Tab");
    const inSheet = await page.evaluate(() =>
      Boolean(
        document.activeElement?.closest('[data-testid="flows-right-sheet"]')
      )
    );
    expect(inSheet).toBe(false);
  }
  await canvasNode(page, "agent-a").click();
  await expect(sheet).toHaveAttribute("data-state", "open");
  await expect(sheet).not.toHaveAttribute("inert");
});

test.describe("Version diffs and proposals on a phone", () => {
  const sheet = (page: Page) => page.getByTestId("flows-right-sheet");

  async function openPatchEditor(page: Page) {
    await setupPatchEditor(page, "dark");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/alex/automations/flow-1");
    await expect(page.locator(".flows-pane")).toHaveClass(/flows-pane-phone/);
    await expect(canvasNode(page, "agent-1")).toBeVisible();
  }

  test("a version opened from the chip shows its review in the sheet, and Close ends it", async ({
    page,
  }) => {
    await openPatchEditor(page);
    await page.getByTestId("flow-version-menu").click();
    await page.getByTestId("flow-version-1").click();

    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    const review = sheet(page).getByTestId("flow-patch-review");
    await expect(review).toContainText("v1 vs draft");
    await review.getByRole("button", { name: "Close", exact: true }).click();

    await expect(sheet(page)).toHaveAttribute("data-state", "closed");
    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
  });

  test("a proposal keeps its review and the composer's Apply in the sheet after X", async ({
    page,
  }) => {
    await stubAssistantTurns(page, [
      { summary: "Notify #ops on failure.", graph: notifyPatchGraph },
    ]);
    await openPatchEditor(page);
    await canvasNode(page, "agent-1").click();
    // The sheet is inert until it has opened; typing earlier is lost.
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    const input = sheet(page).getByTestId("flow-assistant-input");
    await input.fill("Post to #ops when the review fails.");
    await input.press("Enter");
    await expect(
      sheet(page).getByTestId("flow-assistant-composer")
    ).toHaveAttribute("data-state", "pending");

    const reply = sheet(page).getByTestId("flow-assistant-reply").first();
    await expect(reply).toHaveText("Notify #ops on failure.");

    // X shows the review; the conversation stays, because the composer is
    // never remounted between the sheet's views.
    await sheet(page).getByRole("button", { name: "Close inspector" }).click();
    await expect(sheet(page)).toHaveAttribute("data-state", "open");
    await expect(sheet(page).getByTestId("flow-patch-review")).toContainText(
      "Patch · 2 changes"
    );
    await expect(reply).toHaveText("Notify #ops on failure.");
    await sheet(page).getByTestId("flow-assistant-accept").click();

    await expect(page.getByTestId("flow-patch-review")).toHaveCount(0);
    await expect(sheet(page)).toHaveAttribute("data-state", "closed");
    await expect(
      page.locator('.react-flow__node[data-id="notify-ops"]')
    ).toHaveCount(1);

    // Reopened, the sheet still holds the exchange and its outcome.
    await canvasNode(page, "agent-1").click();
    await expect(reply).toHaveText("Notify #ops on failure.");
    await expect(
      sheet(page).getByText("Applied to draft.", { exact: true })
    ).toBeVisible();
  });
});
