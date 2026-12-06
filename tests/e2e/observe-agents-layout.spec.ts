import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import type { ObservabilityJob } from "../../lib/types";
import {
  linkedVercelCapability,
  mockActivationFlow,
} from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  buildObservabilitySummary,
  buildSandboxBackedCall,
} from "./helpers/sandbox-fixtures";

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

async function openObserve(page: Page, query = "") {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.route("**/api/observability/stats*", (route) =>
    fulfillJson(route, buildObservabilitySummary([]))
  );
  await page.route("**/api/observability/jobs?*", (route) =>
    fulfillJson(route, { jobs: [run], total: 1, page: 1, limit: 25 })
  );
  await page.route(`**/api/observability/jobs/${run.id}?*`, (route) =>
    fulfillJson(route, {
      run: { ...run, dispatch_events: [], ai_calls: [], review_findings: [] },
    })
  );
  await page.route("**/api/observability/calls?*", (route) =>
    fulfillJson(route, { calls: [call], total: 1, page: 1, limit: 25 })
  );
  await page.goto(scopedPath(`observability${query}`));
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
};

test.describe("Observe on the kit", () => {
  test("desktop: 28px date range and tabs, five stat tiles, 44px run rows, a 400px inspector", async ({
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

    await row.getByRole("button", { name: "Inspect Review PR #1477" }).click();
    const inspector = page.getByRole("region", { name: "Run details" });
    await px(inspector, "width", 400);
    await expect(
      inspector.getByRole("heading", { name: "Review PR #1477" })
    ).toBeVisible();
    await px(inspector.getByRole("tab", { name: "Summary" }), "height", 28);
    // The table stays beside the inspector, without the columns it no longer has room for.
    await expect(row).toBeVisible();
    await expect(row).not.toContainText("acme/widgets");
    await inspector.getByRole("button", { name: "Back to runs" }).click();
    await expect(inspector).toHaveCount(0);
    await expect(row).toContainText("acme/widgets");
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
    const bounds = await inspector.boundingBox();
    expect(bounds?.width).toBe(390 - 32);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});

const connectedUser = {
  id: "user-1",
  email: "alex@example.com",
  username: "alex",
  name: "Alex",
  avatar_url: "https://example.com/avatar.png",
  github_connected: true,
  github_app_connected: true,
  github_app_available: true,
  github_connection_mode: "app" as const,
  vercel: linkedVercelCapability,
};

const enabledModel = {
  id: "minimax/minimax-m2.7",
  provider: "minimax",
  name: "MiniMax M2.7",
  context_length: 1_000_000,
  capabilities: ["tool-use"],
  is_available: true,
};

const agentAt = (ordinal: number) => ({
  id: `00000000-0000-4000-8000-00000000000${ordinal}`,
  user_id: "user-1",
  team_id: null,
  name: `REVIEWER-${ordinal}`,
  slug: `reviewer-${ordinal}`,
  model: enabledModel.id,
  system_prompt: "Review the pull request.",
  description: "Reviews pull requests for correctness and style regressions.",
  category: "code-review",
  source_template: null,
  created_at: "2026-09-01T00:00:00.000Z",
  shared: false,
  owned: true,
  skill_ids: [],
  rule_ids: [],
});

async function mockAgentsShell(page: Page) {
  await enableScopedE2EAuth(page);
  await page.route("**/api/auth/user", (route) =>
    fulfillJson(route, { user: connectedUser })
  );
  await page.route("**/api/settings", (route) =>
    fulfillJson(route, { default_model: enabledModel.id, theme: "dark" })
  );
  await page.route("**/api/memberships", (route) => fulfillJson(route, []));
  await page.route("**/api/models", (route) =>
    fulfillJson(route, {
      models: [enabledModel],
      catalog: [{ ...enabledModel, is_enabled: true }],
    })
  );
  await page.route("**/api/repos**", (route) => fulfillJson(route, []));
  await page.route("**/api/agents", (route) =>
    fulfillJson(route, [agentAt(1), agentAt(2), agentAt(3)])
  );
  await page.route("**/api/agents/usage", (route) => fulfillJson(route, {}));
  await page.route("**/api/agent-categories", (route) =>
    fulfillJson(route, [])
  );
  await page.route("**/api/skills**", (route) =>
    fulfillJson(route, [
      {
        id: "skill-1",
        name: "Deploy checklist",
        description: "Steps before shipping",
        scope: { kind: "global" },
        content: "# Deploy",
        is_public: false,
        tags: [],
        usage_count: 2,
        created_at: "2026-09-01T00:00:00.000Z",
      },
    ])
  );
  await page.route("**/api/skills/catalog**", (route) =>
    fulfillJson(route, {
      skills: [
        {
          id: "skill-1",
          slug: "deploy-checklist",
          name: "Deploy checklist",
          description: "Steps before shipping",
        },
      ],
    })
  );
  await page.route("**/api/skills/registry*", (route) =>
    fulfillJson(route, {
      skills: [
        {
          id: "acme/toolbox/review-bot",
          skillId: "review-bot",
          name: "Review Bot",
          source: "acme/toolbox",
          installs: 42,
          description: "Review incoming pull requests",
        },
      ],
    })
  );
  await page.route("**/api/rules**", (route) =>
    fulfillJson(route, [
      {
        id: "rule-1",
        name: "Review rules",
        content: "Original instructions",
        type: "rules",
      },
    ])
  );
  await page.route("**/api/memories**", (route) =>
    fulfillJson(route, {
      session: [],
      semantic: [],
      episodic: [],
      procedural: [],
      counts: { session: 0, semantic: 2, episodic: 0, procedural: 0 },
    })
  );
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

test.describe("Agents on the kit", () => {
  test("desktop roster: shared head with the section tabs, 28px search, 24px category chips, cards three across", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/roster"));

    await expect(
      page.getByRole("heading", { level: 1, name: "Agents" })
    ).toBeVisible();
    const rosterTab = page.getByTestId("subnav-roster");
    await px(rosterTab, "height", 28);
    await expect(rosterTab).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("subnav-memories")).not.toHaveAttribute(
      "aria-current",
      "page"
    );
    await px(page.getByRole("button", { name: "New Agent" }), "height", 32);
    await px(page.locator(".app-search"), "height", 28);
    const allTab = page.getByRole("tab", { name: /^All \(3\)$/ });
    await px(allTab, "height", 24);
    await expect(allTab).toHaveAttribute("aria-selected", "true");
    const grid = page
      .getByTestId("agent-roster")
      .locator(".grid")
      .filter({
        has: page.getByText("REVIEWER-1", { exact: true }),
      });
    expect(await gridColumns(grid)).toBe(3);
    await expect(page.getByRole("button", { name: "Run" })).toHaveCount(3);
  });

  test("1200 and 390: the card grid goes two-up, then one-up with the head action kept", async ({
    page,
  }) => {
    await mockAgentsShell(page);
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto(scopedPath("agents/roster"));
    const grid = page
      .getByTestId("agent-roster")
      .locator(".grid")
      .filter({
        has: page.getByText("REVIEWER-1", { exact: true }),
      });
    expect(await gridColumns(grid)).toBe(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".app-chrome-title")).toHaveText("Agents");
    expect(await gridColumns(grid)).toBe(1);
    await expect(page.getByRole("button", { name: "New Agent" })).toBeVisible();
    // The section tabs scroll sideways instead of widening the page.
    await expect(page.getByTestId("subnav-memories")).toBeVisible();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });

  test("skills, rules and memories share the head and sit on kit panels", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);

    await page.goto(scopedPath("agents/skills"));
    await expect(page.getByTestId("subnav-skills")).toHaveAttribute(
      "aria-current",
      "page"
    );
    await px(page.getByRole("tab", { name: "skills.sh" }), "height", 28);
    await expect(page.getByRole("tab", { name: "skills.sh" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    const registryRow = page
      .getByTestId("skills-browse")
      .locator(".app-list-row")
      .filter({ hasText: "Review Bot" });
    await px(registryRow, "height", 44);
    await px(
      registryRow.getByRole("button", { name: "Install", exact: true }),
      "height",
      28
    );
    await page.getByRole("tab", { name: /^Installed/ }).click();
    await expect(page.getByTestId("skill-handle")).toHaveText([
      "$deploy-checklist",
    ]);

    await page.getByTestId("subnav-rules").click();
    await expect(page).toHaveURL(/\/agents\/rules$/);
    await expect(
      page.getByRole("button", { name: "New Rule", exact: true })
    ).toBeVisible();
    const rulesLayout = page.getByTestId("rules-layout");
    expect(await gridColumns(rulesLayout)).toBe(2);
    const ruleRow = rulesLayout
      .locator(".app-list-row")
      .filter({ hasText: "Review rules" });
    await px(ruleRow, "height", 44);
    await ruleRow.click();
    await expect(
      page.getByText("Original instructions", { exact: true })
    ).toHaveCount(2);
    // Nothing on the page is a text field until a rule is edited.
    await expect(page.getByRole("textbox")).toHaveCount(0);

    await page.getByTestId("subnav-memories").click();
    await expect(page).toHaveURL(/\/agents\/context$/);
    await px(page.getByRole("group", { name: "Memory scope" }), "height", 28);
    await px(page.getByLabel("Memory project"), "height", 28);
    const factsChip = page.getByRole("button", { name: "Facts (2)" });
    await px(factsChip, "height", 24);
    await expect(factsChip).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("memories-lane")).toContainText("Facts");
  });

  test("phone rules: the list stacks over the editor and nothing widens the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/rules"));
    expect(await gridColumns(page.getByTestId("rules-layout"))).toBe(1);
    await expect(
      page.getByRole("button", { name: "New Rule", exact: true })
    ).toBeVisible();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});
