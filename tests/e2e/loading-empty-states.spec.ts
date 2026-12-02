import { expect, test, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  connectedUser,
  fulfillJson,
  mockProjectsDashboard,
  syncedRepo,
} from "./helpers/activation-fixtures";

type Matcher = string | RegExp;

/** Answer a GET only after the test has inspected the loading state. */
async function holdRoute(page: Page, url: Matcher, body: unknown) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await released;
    await fulfillJson(route, body).catch(() => {});
  });
  return release;
}

async function mockDashboard(page: Page) {
  await enableScopedE2EAuth(page);
  await mockProjectsDashboard(page, {
    user: connectedUser,
    repos: [syncedRepo],
    sandboxes: [],
  });
  await page.route("**/api/realtime/events?*", (route) =>
    route.fulfill({ status: 204 })
  );
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    })
  );
}

test("sandboxes show a loading state, then the empty state only after the first load", async ({
  page,
}) => {
  await mockDashboard(page);
  const release = await holdRoute(page, /\/api\/sandbox$/, { sandboxes: [] });
  await page.goto(scopedPath("sandboxes"));

  await expect(
    page.getByRole("status", { name: "Loading sandboxes" })
  ).toBeVisible();
  await expect(
    page.getByText("No sandboxes match the current filters.")
  ).toHaveCount(0);

  release();
  await expect(
    page.getByText("No sandboxes match the current filters.")
  ).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Loading sandboxes" })
  ).toHaveCount(0);
});

test("models catalog shows skeleton rows and no counts while the catalog loads", async ({
  page,
}) => {
  await mockDashboard(page);
  await page.route("**/api/settings/model-chain", (route) =>
    fulfillJson(route, { primary: "openai/gpt-5", fallbacks: [] })
  );
  await page.route("**/api/models/provider-icons", (route) =>
    fulfillJson(route, { providers: [] })
  );
  const release = await holdRoute(page, "**/api/models", {
    models: [{ id: "openai/gpt-5", context_length: 128000 }],
    catalog: [
      {
        id: "openai/gpt-5",
        provider: "openai",
        name: "GPT-5",
        context_length: 128000,
        pricing_input: 0.000001,
        pricing_output: 0.000002,
        capabilities: [],
        is_available: true,
        is_recommended: false,
        recommendation_bucket: null,
        recommendation_rank: null,
        recommendation_reason: null,
        recommended_at: null,
        is_enabled: true,
      },
    ],
  });
  await page.goto(scopedPath("models/catalog"));

  await expect(
    page.getByRole("status", { name: "Loading models" })
  ).toBeVisible();
  await expect(
    page.getByText("No models match the current filters.")
  ).toHaveCount(0);
  await expect(
    page.getByTestId("models-recommendation-freshness")
  ).not.toContainText("0 of 0");

  release();
  await expect(page.getByTestId("models-row")).toHaveCount(1);
  await expect(
    page.getByRole("status", { name: "Loading models" })
  ).toHaveCount(0);
  await expect(
    page.getByTestId("models-recommendation-freshness")
  ).toContainText("1 of 1 models");
});

test("assignments show a loading state, then an empty state when there are none", async ({
  page,
}) => {
  await mockDashboard(page);
  const release = await holdRoute(page, "**/api/assignments", []);
  await page.goto(scopedPath("automations?view=assignments"));

  await expect(
    page.getByRole("status", { name: "Loading assignments" })
  ).toBeVisible();
  await expect(page.getByTestId("assignments-empty-state")).toHaveCount(0);

  release();
  const empty = page.getByTestId("assignments-empty-state");
  await expect(empty).toBeVisible();
  await expect(
    empty.getByRole("heading", { name: "No assignments" })
  ).toBeVisible();
  await expect(
    empty.getByRole("link", { name: "Open automations" })
  ).toBeVisible();
});

const emptyMemories = {
  session: [],
  semantic: [],
  episodic: [],
  procedural: [],
  counts: { session: 0, semantic: 0, episodic: 0, procedural: 0 },
};

const surfaces: Array<{
  name: string;
  path: string;
  url: Matcher;
  body: unknown;
  label: string;
  /** Tab to open before the surface fetches. */
  tab?: string;
}> = [
  {
    name: "agent roster",
    path: "agents/roster",
    url: "**/api/agents",
    body: [],
    label: "Loading agents",
  },
  {
    name: "rules",
    path: "agents/rules",
    url: /\/api\/rules\?table=agent_rules$/,
    body: [],
    label: "Loading rules",
  },
  {
    name: "memories",
    path: "agents/context",
    url: /\/api\/memories(?:\?.*)?$/,
    body: emptyMemories,
    label: "Loading memories",
  },
  {
    name: "triggers",
    path: "triggers",
    url: "**/api/triggers",
    body: [],
    label: "Loading triggers",
  },
  {
    name: "delivery pull requests",
    path: "delivery",
    url: "**/api/github/pulls?**",
    body: { pulls: [] },
    label: "Loading pull requests",
    tab: "Pull requests",
  },
  {
    name: "connections",
    path: "connections",
    url: "**/api/connections",
    body: { connections: [] },
    label: "Loading connections",
  },
  {
    name: "teams settings",
    path: "settings/teams",
    url: "**/api/memberships",
    body: {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [],
    },
    label: "Loading teams",
  },
  {
    name: "repositories settings",
    path: "settings/repositories",
    url: /\/api\/repos\?show_hidden=true$/,
    body: [syncedRepo],
    label: "Loading repositories",
  },
];

for (const surface of surfaces) {
  test(`${surface.name} show a skeleton status while loading and clear it when data arrives`, async ({
    page,
  }) => {
    await mockDashboard(page);
    await page.route("**/api/github/installations", (route) =>
      fulfillJson(route, [])
    );
    const release = await holdRoute(page, surface.url, surface.body);
    await page.goto(scopedPath(surface.path));
    if (surface.tab) await page.getByRole("tab", { name: surface.tab }).click();

    const status = page.getByRole("status", { name: surface.label });
    await expect(status).toBeVisible();
    await expect(
      status.locator('[data-slot="skeleton"]').first()
    ).toBeVisible();

    release();
    await expect(status).toHaveCount(0);
  });
}
