import { expect, test } from "@playwright/test";
import { automationsListFixture } from "./helpers/automations-list-fixtures";
import {
  flowPayload,
  fulfillJson,
  setupWorkflowsPage,
} from "./helpers/flows-pane-theme-fixtures";

test.describe("Automation editor header", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("should carry the editor's state and actions in one 44px row", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations/flow-1");

    const header = page.getByTestId("flow-editor-header");
    await expect(header).toBeVisible();
    expect((await header.boundingBox())?.height).toBe(44);
    await expect(page.getByTestId("flow-version-menu")).toHaveText("v1 · Live");
    await expect(page.getByTestId("flow-save-status")).toHaveText("Saved");
    // The board leaves the run estimate and undo/redo out of the row: the
    // estimate is Run test's tooltip, undo and redo are shortcuts and in the
    // canvas menu.
    await expect(page.getByTestId("flow-run-estimate")).toHaveCount(0);
    await expect(page.getByTestId("flow-run-test-button")).toHaveAttribute(
      "title",
      "Run test · ~$0.02 / run · ~50s"
    );
    await expect(header.getByRole("button", { name: "Undo" })).toHaveCount(0);
    // Assistant carries its shortcut, as on the board.
    await expect(
      page.getByTestId("flow-assistant-toggle").locator("kbd")
    ).toHaveText(/^(⌘|Ctrl\+)I$/);
    // The name carries the latest run's outcome as the board's status icon.
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("img")
    ).toHaveAttribute("data-status", /^(done|fail|running|skip)$/);
    await expect(page.getByTestId("flow-problems")).toHaveText("0 problems");
    await expect(page.getByTestId("flows-runs-tab")).toHaveText("Runs1");
    await expect(page.getByRole("tab", { name: "Canvas" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.getByTestId("flow-run-test-button")).toBeVisible();
    await expect(page.getByTestId("flow-publish-button")).toBeVisible();
    // Everything lives in the header: no floating canvas toolbar, no second row.
    await expect(page.getByTestId("flow-insert-toolbar")).toHaveCount(0);
    await expect(page.getByTestId("flow-browser-filters")).toHaveCount(0);

    await page.getByTestId("flow-layout-menu").click();
    await expect(
      page.getByRole("menuitem", { name: "Tidy graph" })
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // Assistant brings the chat pinned at the inspector's foot into focus.
    await page.getByTestId("flow-assistant-toggle").click();
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();
    await expect(page.getByTestId("flow-assistant-input")).toBeFocused();
  });

  test("should make Publish the solid neutral primary once the draft differs from the live version", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations/flow-1");

    // Nothing to publish: the draft is the live version.
    const publish = page.getByTestId("flow-publish-button");
    await expect(publish).toHaveText("Publish changes");
    await expect(publish).toBeDisabled();

    await page.getByTestId("flow-library-add-agent").click();
    await expect(publish).toBeEnabled();
    // The disabled state fades it; wait out the transition back to full.
    await expect
      .poll(() =>
        publish.evaluate((button) => getComputedStyle(button).opacity)
      )
      .toBe("1");
    const fill = await publish.evaluate((button) => {
      const probe = document.createElement("div");
      probe.style.background = "var(--primary)";
      document.body.append(probe);
      const primary = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const style = getComputedStyle(button);
      return {
        background: style.backgroundColor,
        opacity: style.opacity,
        primary,
      };
    });
    expect(fill.opacity).toBe("1");
    expect(fill.background).toBe(fill.primary);
    // Neutral, never the retired orange: the channels sit together.
    const [red, green, blue] = (fill.background.match(/\d+(\.\d+)?/g) ?? [])
      .slice(0, 3)
      .map(Number);
    expect(Math.abs(red - green)).toBeLessThan(16);
    expect(Math.abs(green - blue)).toBeLessThan(16);
  });

  test("should list the draft's validation problems from the amber chip", async ({
    page,
  }) => {
    const brokenDraft = {
      ...flowPayload.draft_graph,
      nodes: [
        ...flowPayload.draft_graph.nodes,
        {
          id: "agent-2",
          type: "agent",
          position: { x: 380, y: 360 },
          data: { label: "Stray agent", agentId: "agent-1" },
        },
      ],
    };
    await setupWorkflowsPage(page, "light");
    await page.route("**/api/flows/flow-1", (route) =>
      fulfillJson(route, { ...flowPayload, draft_graph: brokenDraft })
    );
    await page.goto("/alex/automations/flow-1");

    const chip = page.getByTestId("flow-problems");
    await expect(chip).toContainText(/\d+ problems?/);
    await chip.click();
    await expect(page.getByTestId("flow-problems-list")).toContainText(
      'Node "Stray agent" is disconnected from the start node.'
    );
  });

  test("should switch to another automation from the breadcrumb switcher", async ({
    page,
  }) => {
    const flows = automationsListFixture();
    await setupWorkflowsPage(page, "dark", { flows });
    await page.route("**/api/flows/flow-paused", (route) =>
      fulfillJson(route, { ...flows[2], id: "flow-paused" })
    );
    await page.route(/\/api\/flows\/flow-paused\/runs\?/, (route) =>
      fulfillJson(route, { runs: [] })
    );
    await page.goto("/alex/automations/flow-1");

    await page.getByTestId("flow-switcher").click();
    await page.getByRole("menuitem", { name: "Weekly repo health" }).click();

    await expect(page).toHaveURL(/\/alex\/automations\/flow-paused$/);
    await expect(page.getByTestId("flow-name-input")).toHaveValue(
      "Weekly repo health"
    );
    await expect(page.getByTestId("flow-version-menu")).toHaveText(
      "v1 · Paused"
    );
  });

  test("should stay on the Runs tab when switching automations from it", async ({
    page,
  }) => {
    const flows = automationsListFixture();
    await setupWorkflowsPage(page, "dark", { flows });
    await page.route("**/api/flows/flow-paused", (route) =>
      fulfillJson(route, { ...flows[2], id: "flow-paused" })
    );
    await page.route(/\/api\/flows\/flow-paused\/runs\?/, (route) =>
      fulfillJson(route, { runs: [] })
    );
    await page.goto("/alex/automations/flow-1?tab=runs");
    await expect(page.getByTestId("flows-runs-tab")).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await page.getByTestId("flow-switcher").click();
    await page.getByRole("menuitem", { name: "Weekly repo health" }).click();

    // The URL keeps the tab, so a reload lands where the user is looking.
    await expect(page).toHaveURL(/\/alex\/automations\/flow-paused\?tab=runs$/);
    await page.reload();
    await expect(page.getByTestId("flows-runs-tab")).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("should collapse the node palette to an icon strip that still adds nodes", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark");
    await page.goto("/alex/automations/flow-1");
    await expect(page.getByPlaceholder("Search nodes…")).toBeVisible();
    // The palette holds nodes only: no workflow picker, templates, or filters.
    await expect(page.getByTestId("flow-node-library")).not.toContainText(
      "Workflow"
    );
    await expect(page.locator(".react-flow__node").first()).toBeVisible();
    const initialNodes = await page.locator(".react-flow__node").count();

    await page.getByRole("button", { name: "Collapse node palette" }).click();
    const palette = page.getByTestId("flow-node-library");
    await expect(palette).toHaveAttribute("data-collapsed", "true");
    expect((await palette.boundingBox())?.width).toBe(44);

    await palette.getByRole("button", { name: "Add Wait" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(
      initialNodes + 1
    );
  });

  test("should fold the Layout menu away when the pane is narrow", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/alex/automations/flow-1");
    const layout = page.getByTestId("flow-layout-menu");
    await expect(layout).toBeVisible();

    // The header narrows with the pane, not the window: a workspace pane
    // under 896px wide drops Layout before the actions it would crowd.
    await page
      .locator(".flows-pane")
      .evaluate((pane) => ((pane as HTMLElement).style.width = "860px"));
    await expect(layout).toBeHidden();
  });

  test("should keep every header control clear of its neighbours at common widths", async ({
    page,
  }) => {
    await setupWorkflowsPage(page, "dark", { flows: automationsListFixture() });
    await page.goto("/alex/automations/flow-1");
    await expect(page.getByTestId("flow-editor-header")).toBeVisible();

    // Below 1024px the editor takes the phone header (flows-phone-layout.spec.ts).
    for (const width of [1024, 1180, 1280, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      // Each visible control and status must be hit at its own centre, not
      // covered by a neighbour or clipped away: a shrinking breadcrumb used to
      // spill under the save state at 1280px.
      const blocked = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-testid="flow-editor-header"] :is(a, button:enabled, input, [data-testid="flow-problems"], [data-testid="flow-save-status"])'
          ),
        ]
          .filter((element) => element.getClientRects().length > 0)
          .filter((element) => {
            const box = element.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) return false;
            const hit = document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2
            );
            return !hit || !element.contains(hit);
          })
          .map(
            (element) =>
              element.getAttribute("data-testid") ??
              element.getAttribute("aria-label") ??
              element.textContent
          )
      );
      expect(blocked, `blocked header controls at ${width}px`).toEqual([]);

      // "NEXTJS-REVIEWER · PR opened": the part after the dot gives way first,
      // so the name itself is only cut once the suffix is gone entirely.
      const name = await page
        .getByTestId("flow-editor-header")
        .getByText("NEXTJS-REVIEWER", { exact: true })
        .evaluate((element) => ({
          cut: element.scrollWidth > element.clientWidth,
          suffixWidth:
            element.nextElementSibling?.getBoundingClientRect().width ?? 0,
        }));
      if (name.cut) {
        expect(name.suffixWidth, `suffix kept at ${width}px`).toBe(0);
      }
      if (width >= 1180) {
        expect(name.cut, `name truncated at ${width}px`).toBe(false);
      }
    }
  });
});
