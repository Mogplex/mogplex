// Shared fixtures for the Agents section layout specs (roster, editor,
// skills, rules, memories).
import { expect, type Locator, type Page, type Route } from "@playwright/test";
import { linkedVercelCapability } from "./activation-fixtures";
import { enableScopedE2EAuth } from "./auth";

// Computed sizes retry until layout settles; a bounding box read
// mid-transition is off by a hundred-thousandth of a pixel.
export const px = (
  locator: Locator,
  property: "height" | "width",
  size: number
) => expect(locator).toHaveCSS(property, `${size}px`);

export const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

export const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

export async function fulfillJson(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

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

export const agentAt = (ordinal: number) => ({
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
  // Two of the three agents attach the fixture rule.
  rule_ids: ordinal < 3 ? ["rule-1"] : [],
});

export async function mockAgentsShell(page: Page) {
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
        {
          id: "acme/toolbox/deploy-checklist",
          skillId: "deploy-checklist",
          name: "Deploy checklist",
          source: "acme/toolbox",
          installs: 9,
          description: "Steps before shipping",
        },
      ],
    })
  );
  await page.route("**/api/rules**", (route) =>
    fulfillJson(route, [
      {
        id: "rule-1",
        name: "Review rules",
        content: "# Review rules\n\n- **Original** instructions",
        type: "rules",
      },
    ])
  );
  // A search returns nothing, so a test can tell a searched lane from the full one.
  await page.route("**/api/memories**", (route) =>
    fulfillJson(route, {
      session: [],
      semantic: new URL(route.request().url()).searchParams.has("q")
        ? []
        : [
            {
              id: "memory-1",
              lane: "semantic",
              content: "Files stay at or under 500 lines.",
              metadata: { source: "promotion" },
              created_at: "2026-11-20T12:00:00.000Z",
              updated_at: "2026-11-20T12:00:00.000Z",
            },
          ],
      episodic: [],
      procedural: [],
      counts: { session: 0, semantic: 2, episodic: 0, procedural: 0 },
    })
  );
}
