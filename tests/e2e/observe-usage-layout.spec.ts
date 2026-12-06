import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  buildObservabilitySummary,
  buildSandboxBackedCall,
} from "./helpers/sandbox-fixtures";

// Computed sizes retry until layout settles.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

async function fulfillJson(route: Route, data: unknown) {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

const call = {
  ...buildSandboxBackedCall({
    repoId: "repo-1",
    sandboxRecordId: "sandbox-record-1",
    sandboxId: "sandbox-1",
    previewUrl: null,
    computeBillingSource: "platform",
    billingProjectId: null,
    billingTeamId: null,
    aiBillingSource: "platform",
    model: "openai/gpt-5.2",
  }),
  type: "chat",
  status: "success",
  input_tokens: 1_240_000,
  output_tokens: 18_400,
  cost_usd: 0.38,
  duration_ms: 108_000,
  cache_read_input_tokens: 986_000,
};

const approval = {
  id: "approval-1",
  job_run_id: "run-1",
  flow_id: "flow-1",
  node_id: "node-1",
  created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
  expires_at: new Date(Date.now() + 48 * 60_000 + 30_000).toISOString(),
  wait_config: {
    kind: "tool_approval",
    toolName: "github_merge_pull_request",
    toolCallId: "tool-call-1",
    toolInput: "{}",
    nodeId: "node-1",
    nodeLabel: "Merge PR",
    agentName: "Release train",
    repoFullName: "Mogplex/mogplex",
  },
};

const request = {
  id: "00000000-0000-4000-8000-000000000088",
  assignment_id: null,
  trigger_id: null,
  status: "running",
  created_at: "2026-12-05T10:00:00Z",
  started_at: "2026-12-05T10:00:00Z",
  completed_at: null,
  input_tokens: 0,
  output_tokens: 0,
  duration_ms: null,
  cost_usd: null,
  error: null,
  start_attempts: 1,
  metadata: {
    run_status: "awaiting_input",
    pr_title: "Bump next from 16.1.2 to 16.1.4",
  },
  source_kind: "agent",
  source_type: "api",
  repo: { id: "repo-1", full_name: "Mogplex/mogplex" },
  agent: { id: "agent-1", name: "Dependency Agent", slug: "deps" },
  latest_ai_call: null,
  latest_dispatch_event: null,
  repairable: false,
  requeueable: false,
  cancelable: true,
};

async function openObserve(page: Page, query: string) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.route("**/api/observability/stats*", (route) =>
    fulfillJson(route, buildObservabilitySummary([]))
  );
  await page.route("**/api/observability/jobs?*", (route) => {
    const status = new URL(route.request().url()).searchParams.get("status");
    const jobs = status === "awaiting_input" ? [request] : [];
    return fulfillJson(route, { jobs, total: jobs.length, page: 1, limit: 25 });
  });
  await page.route("**/api/flows/approvals", (route) =>
    fulfillJson(route, { approvals: [approval], hasMore: false })
  );
  await page.route("**/api/observability/call-events*", (route) =>
    fulfillJson(route, {
      events: ["read_file", "edit_file", "run_tests", "write_file"].map(
        (tool, index) => ({
          id: `event-${index}`,
          ai_call_id: call.id,
          user_id: "user-1",
          conversation_id: null,
          repo_id: "repo-1",
          event_type: "tool_finished",
          tool_name: tool,
          message: null,
          payload: {},
          created_at: `2026-12-05T14:0${index}:07`,
        })
      ),
    })
  );
  await page.route("**/api/observability/calls?*", (route) =>
    fulfillJson(route, { calls: [call], total: 1, page: 1, limit: 25 })
  );
  await page.goto(scopedPath(`observability${query}`));
}

test.describe("Observe usage calls", () => {
  test("desktop: 44px rows across eight columns, expanding in place", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openObserve(page, "?view=usage");
    const row = page.getByTestId(`observe-call-${call.id}`);
    await px(row, "height", 44);
    expect(await gridColumns(row)).toBe(8);
    await expect(row).toContainText("gpt-5.2");
    await expect(row).toContainText("1.24M in · 18.4K out");
    await expect(row).toContainText("$0.38");
    await expect(row).toContainText("1m 48s");
    await expect(page.getByLabel("Call status")).toBeVisible();
    await expect(
      page.getByLabel("Call status").locator("option:checked")
    ).toHaveText("All results");
    await row.getByRole("button", { expanded: false }).click();
    await expect(page.getByTestId("observe-call-detail")).toBeVisible();
    await expect(row).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByTestId("observe-call-detail").getByRole("cell")
    ).toHaveAttribute("aria-colspan", "8");
    // The detail: a property grid beside a 240px event timeline, then
    // Collapse at the foot.
    const detail = page.getByTestId("observe-call-detail");
    await expect(detail.getByText("Cost state", { exact: true })).toBeVisible();
    await expect(
      detail.getByText("Cached input", { exact: true })
    ).toBeVisible();
    await expect(detail.getByText("986K of 1.24M")).toBeVisible();
    const timeline = detail.getByTestId("observe-call-timeline");
    await px(timeline, "width", 240);
    await expect(timeline).toContainText("3 of 4 events");
    await expect(timeline).toContainText("Tool call: write_file");
    await expect(timeline).not.toContainText("Tool call: read_file");
    await timeline.getByRole("button", { name: "Show all 4" }).click();
    await expect(timeline).toContainText("Tool call: read_file");
    // Without a gateway-reconciled source the cost is recorded, not reconciled.
    await expect(detail.getByText("Recorded", { exact: true })).toBeVisible();
    await expect(detail.getByText("Reconciled", { exact: true })).toHaveCount(
      0
    );
    await detail.getByRole("button", { name: "Collapse" }).click();
    await expect(detail).toHaveCount(0);
    // Focus returns to the row that opened the card.
    await expect(row.getByRole("button", { expanded: false })).toBeFocused();
    await row.getByRole("button", { expanded: false }).click();
    // Table navigation reaches the detail: it is a row with one cell.
    await expect(page.getByTestId("observe-call-detail")).toHaveAttribute(
      "role",
      "row"
    );

    // Just above the card breakpoint the fixed columns still leave Who room.
    await page.setViewportSize({ width: 1024, height: 900 });
    const who = await row.getByRole("button", { expanded: true }).boundingBox();
    expect(who?.width ?? 0).toBeGreaterThanOrEqual(100);
  });

  test("phone: calls are cards with the tokens and age, the detail fits the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openObserve(page, "?view=usage");
    const row = page.getByTestId(`observe-call-${call.id}`);
    await expect(row).toHaveCSS("display", "flex");
    await expect(row.getByText("1.24M in · 18.4K out")).toBeVisible();
    await expect(row.getByText("$0.38")).toBeHidden();
    // The search takes the row; the result filter folds behind Filters.
    await expect(page.getByLabel("Call status")).toBeHidden();
    await expect(page.getByLabel("Search activity")).toBeVisible();
    const filters = page.getByRole("button", { name: /^Filters/ });
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await filters.click();
    await expect(filters).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByLabel("Call status")).toBeVisible();
    await filters.click();
    await expect(page.getByLabel("Call status")).toBeHidden();
    await row.getByRole("button", { expanded: false }).click();
    const detail = page.getByTestId("observe-call-detail");
    await expect(detail).toBeVisible();
    const bounds = await detail.boundingBox();
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(
      390 - 16
    );
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});

test.describe("Observe needs attention", () => {
  test("one realtime stream keeps all three attention queues live", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const urls: string[] = [];
      Object.defineProperty(window, "streamUrls", { value: urls });
      const NativeEventSource = window.EventSource;
      window.EventSource = class extends NativeEventSource {
        constructor(url: string | URL, options?: EventSourceInit) {
          super(url, options);
          urls.push(String(url));
        }
      };
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openObserve(page, "?view=usage");
    await expect(page.getByTestId("observe-needs-attention")).toContainText(
      "2 open"
    );
    const streams = await page.evaluate(
      () => (window as unknown as { streamUrls: string[] }).streamUrls
    );
    const tables = streams.map(
      (url) => new URL(url, "https://local").searchParams.get("tables") ?? ""
    );
    // Approvals, agent requests and waiting runs share one flow_waits +
    // job_runs stream; the only runs-query stream is the Runs tab's own.
    expect(tables.filter((set) => set.includes("flow_waits"))).toEqual([
      "flow_waits,job_runs",
    ]);
    expect(
      tables.filter((set) => set.includes("external_agent_runs"))
    ).toHaveLength(1);
  });

  test("desktop: a 340px column beside the calls with approvals, requests and failure history", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openObserve(page, "?view=usage");
    await expect(
      page.getByRole("tab", { name: /^Needs attention/ })
    ).toContainText("2");
    const side = page.getByTestId("observe-needs-attention");
    await px(side, "width", 340);
    await expect(side).toContainText("2 open");
    // The column sits beside the call table, not under it.
    const table = await page
      .getByTestId(`observe-call-${call.id}`)
      .boundingBox();
    const column = await side.boundingBox();
    expect((table?.x ?? 0) + (table?.width ?? 0)).toBeLessThanOrEqual(
      column?.x ?? 0
    );
    expect(column?.y ?? 0).toBeLessThan(table?.y ?? 0);

    const card = side.getByTestId("observe-approval");
    await expect(card.getByText("github_merge_pull_request")).toBeVisible();
    await expect(card.getByText("Merge PR · Release train")).toBeVisible();
    // The fixture is built at module load, so allow a minute's rollover.
    await expect(
      card.getByText(
        /^Mogplex\/mogplex · requested 1[23]m ago · expires in 4[78]m$/
      )
    ).toBeVisible();
    await expect(
      card.getByPlaceholder("Optional note to the agent")
    ).toBeVisible();
    // Deny first, Approve last, right-aligned.
    const deny = await card.getByRole("button", { name: "Deny" }).boundingBox();
    const approve = await card
      .getByRole("button", { name: "Approve" })
      .boundingBox();
    expect(deny?.x ?? 0).toBeLessThan(approve?.x ?? 0);
    await expect(side.getByTestId("observe-agent-requests")).toContainText(
      "Needs your input"
    );
    await expect(side.getByText("No runs are waiting to start.")).toBeVisible();

    // Failure history opens on the Attention tab, where the table has room.
    await side
      .getByRole("button", { name: /Failure history in selected dates/ })
      .click();
    await expect(page).toHaveURL(/view=attention/);
    await expect(page.locator("details[open] summary")).toContainText(
      "Failure history in selected dates"
    );
    // Focus follows the reader to the opened history.
    await expect(page.locator("details[open] summary")).toBeFocused();
  });

  test("phone: Usage drops the column, Attention carries the panel", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openObserve(page, "?view=usage");
    await expect(page.getByTestId("observe-needs-attention")).toBeHidden();
    await page.getByRole("tab", { name: /^Attention/ }).click();
    const panel = page.getByTestId("observe-needs-attention");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: "Approve" })).toBeVisible();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});
