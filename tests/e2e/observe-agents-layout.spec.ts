import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import type { ObservabilityJob } from "../../lib/types";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { buildObservabilitySummary } from "./helpers/sandbox-fixtures";

// Computed sizes retry until layout settles; a bounding box read
// mid-transition is off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

async function fulfillJson(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

const run: ObservabilityJob = {
  id: "00000000-0000-4000-8000-000000000077",
  assignment_id: null,
  trigger_id: null,
  status: "success",
  created_at: "2026-09-05T10:00:00Z",
  started_at: "2026-09-05T10:00:00Z",
  completed_at: "2026-09-05T10:01:10Z",
  input_tokens: 100,
  output_tokens: 20,
  duration_ms: 70000,
  cost_usd: 0.352,
  error: null,
  start_attempts: 1,
  metadata: {
    pr_number: 1477,
    pr_title: "Fix mobile canvas header overlap",
    head_ref: "fix/mobile",
  },
  source_kind: "flow",
  source_type: "pr_opened",
  repo: { id: "repo-1", full_name: "acme/widgets" },
  agent: { id: "agent-1", name: "PR Review Agent", slug: "review" },
  latest_ai_call: null,
  latest_dispatch_event: null,
  repairable: false,
  requeueable: false,
  cancelable: false,
};

// A failed run that never recorded a cost.
const failedRun: ObservabilityJob = {
  ...run,
  id: "00000000-0000-4000-8000-000000000078",
  status: "failed",
  cost_usd: null,
  error: "Sandbox boot failed",
  metadata: { pr_number: 1478, pr_title: "Bump deps", head_ref: "deps" },
};

async function openObserve(page: Page, query = "") {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.route("**/api/observability/stats*", (route) =>
    fulfillJson(route, buildObservabilitySummary([]))
  );
  await page.route("**/api/observability/jobs?*", (route) =>
    fulfillJson(route, { jobs: [run, failedRun], total: 2, page: 1, limit: 25 })
  );
  await page.route(`**/api/observability/jobs/${run.id}?*`, (route) =>
    fulfillJson(route, {
      run: { ...run, dispatch_events: [], ai_calls: [], review_findings: [] },
    })
  );
  await page.goto(scopedPath(`observability${query}`));
}

test.describe("Observe on the kit", () => {
  test("desktop: 28px date range and tabs, five stat tiles, 44px run rows, a 400px docked inspector", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openObserve(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Observe" })
    ).toBeVisible();
    await px(page.getByLabel("Date range"), "height", 28);
    await px(page.getByRole("tab", { name: /^Runs/ }), "height", 28);
    // Tabs sit in the head; the health strip follows them, on the Runs tab only.
    const tabs = await page
      .getByRole("tablist", { name: "Observe views" })
      .boundingBox();
    const health = await page.getByTestId("observe-health").boundingBox();
    expect(health?.y ?? 0).toBeGreaterThan(
      (tabs?.y ?? 0) + (tabs?.height ?? 0)
    );
    await expect(page.getByText("Run history", { exact: true })).toHaveCount(0);
    expect(await gridColumns(page.getByTestId("observe-signals"))).toBe(5);
    await px(page.getByLabel("Run status"), "height", 28);
    await expect(
      page.getByLabel("Run status").locator("option:checked")
    ).toHaveText("All statuses");
    await expect(page.getByTestId("observe-runs-live")).toBeVisible();
    const row = page.getByTestId(`observe-run-${run.id}`);
    await px(row, "height", 44);
    await expect(row).toContainText("acme/widgets");
    await expect(row).toContainText("PR Review Agent · pr opened");
    // A 16px status glyph leads the row; the time stands alone and the cost
    // prints in cents.
    const glyph = row.locator('svg[data-state="done"]');
    await px(glyph, "width", 16);
    await expect(row.locator("time")).toHaveText(/ago$/);
    await expect(row).not.toContainText("1m 10s");
    await expect(row.locator("time")).toHaveAttribute("title", /· 1m 10s$/);
    await expect(row).toContainText("$0.35");
    // A failed run leads with the cross, and a missing cost reads "—".
    const failedRow = page.getByTestId(`observe-run-${failedRun.id}`);
    await expect(failedRow.locator('svg[data-state="fail"]')).toHaveCount(1);
    await expect(failedRow).toContainText("—");

    await row.getByRole("button", { name: "Inspect Review PR #1477" }).click();
    const inspector = page.getByRole("region", { name: "Run details" });
    // A 400px dock at the pane's right edge, under the chrome, beside the list.
    await px(inspector, "width", 400);
    const dock = await inspector.boundingBox();
    expect(dock?.x).toBe(1440 - 8 - 400);
    expect(dock?.y).toBe(44);
    await expect(
      inspector.getByRole("heading", { name: "Review PR #1477" })
    ).toBeVisible();
    await expect(inspector.getByTestId("observe-run-properties")).toContainText(
      "PR Review Agent"
    );
    await px(inspector.getByRole("tab", { name: "Summary" }), "height", 28);
    // The live-update state is pinned under the body, beside the Esc hint.
    await expect(inspector.getByText("Esc", { exact: true })).toBeVisible();
    // The list keeps every column, and ends before the dock with room for
    // the run title.
    await expect(row).toBeVisible();
    const workCell = await row
      .locator(`#work-${run.id}`)
      .locator("..")
      .boundingBox();
    expect(workCell?.width ?? 0).toBeGreaterThanOrEqual(120);
    await expect(row).toContainText("acme/widgets");
    const rowBox = await row.boundingBox();
    expect((rowBox?.x ?? 0) + (rowBox?.width ?? 0)).toBeLessThanOrEqual(
      dock?.x ?? 0
    );
    await expect(
      inspector.getByRole("button", { name: "Back to runs" })
    ).toBeHidden();
    await inspector.getByRole("button", { name: "Close", exact: true }).click();
    await expect(inspector).toHaveCount(0);
    await row.getByRole("button", { name: "Inspect Review PR #1477" }).click();
    await expect(inspector).toBeVisible();
    // Escape in the page behind the dock belongs to the page.
    await page.getByLabel("Date range").focus();
    await page.keyboard.press("Escape");
    await expect(inspector).toBeVisible();
    await inspector.focus();
    await page.keyboard.press("Escape");
    await expect(inspector).toHaveCount(0);

    // Below 1400 the dock would squeeze the columns, so the run takes the
    // pane: the sheet spans from the sidebar to the pane's right edge.
    await page.setViewportSize({ width: 1100, height: 900 });
    await row.getByRole("button", { name: "Inspect Review PR #1477" }).click();
    const pane = await inspector.boundingBox();
    expect(pane).toEqual({
      x: 244,
      y: 44,
      width: 1100 - 244 - 8,
      height: 900 - 44 - 8,
    });
    await expect(row).toBeHidden();
    expect(await pageWidth(page)).toBeLessThanOrEqual(1100);
    // Covering the page, the sheet takes it out of the tab order (the sidebar
    // stays usable), and Escape from anywhere closes it.
    const work = page.locator(".observability-work");
    await expect(work).toHaveAttribute("inert", "");
    const nav = page.getByTestId("app-nav-observe");
    await expect(nav).not.toHaveAttribute("inert", "");
    await nav.focus();
    await page.keyboard.press("Escape");
    await expect(inspector).toHaveCount(0);
    await expect(work).not.toHaveAttribute("inert", "");
  });

  test("phone: tiles go two-up, rows become cards, the inspector takes the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openObserve(page);

    await expect(page.locator(".app-chrome-title")).toHaveText("Observe");
    // The head's actions hide on a phone; the range moves into the toolbar
    // beside a Filters button that folds the status and source selects.
    await expect(page.getByLabel("Date range")).toBeVisible();
    await expect(page.getByLabel("Run status")).toBeHidden();
    await page.getByRole("button", { name: "Filters" }).click();
    await expect(page.getByLabel("Run status")).toBeVisible();
    // Four short tabs fit the strip without scrolling.
    const usageTab = await page
      .getByRole("tab", { name: "Usage" })
      .boundingBox();
    expect((usageTab?.x ?? 0) + (usageTab?.width ?? 0)).toBeLessThanOrEqual(
      390 - 16
    );
    await expect(page.getByRole("tab", { name: "Attention" })).toBeVisible();
    expect(await gridColumns(page.getByTestId("observe-signals"))).toBe(2);
    const row = page.getByTestId(`observe-run-${run.id}`);
    await expect(row).toHaveCSS("display", "flex");
    await expect(row).toContainText("Review PR #1477");
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    await row.getByRole("button", { name: "Inspect Review PR #1477" }).click();
    const inspector = page.getByRole("region", { name: "Run details" });
    await expect(inspector).toBeVisible();
    await expect(row).toBeHidden();
    // The run takes the whole screen, over the chrome: back, title, link.
    const bounds = await inspector.boundingBox();
    expect(bounds).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    await expect(
      inspector.getByRole("heading", { name: "Review PR #1477" })
    ).toBeVisible();
    await expect(
      inspector.getByRole("button", { name: "Close", exact: true })
    ).toBeHidden();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
    // Out of the page's tree, it keeps the phone's 44px touch targets, and
    // the covered page leaves the tab order until the panel closes.
    await px(inspector.getByRole("tab", { name: "Summary" }), "height", 44);
    expect(await page.locator("body > [inert]").count()).toBeGreaterThan(0);
    await inspector.getByRole("button", { name: "Back to runs" }).click();
    await expect(inspector).toHaveCount(0);
    await expect(row).toBeVisible();
    await expect(page.locator("body > [inert]")).toHaveCount(0);
    // Focus comes back to the run's title in the list.
    await expect(row.locator(`#work-${run.id}`)).toBeFocused();
  });
});
