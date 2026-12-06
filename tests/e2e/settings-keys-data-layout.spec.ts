// Row descriptions the board fills from data: key hints (prefix and last
// four) on Provider Keys and team keys with who last saved them, member
// counts on Teams, the access terms on Mogplex Keys, and the phone "Connect
// another account" row on Account.
import {
  expect,
  fulfillJson,
  mockTeamSettings,
  TEAM,
  TEAM_SETTINGS_PATH,
  test,
} from "./helpers/run-checks-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  connectedUser,
  mockSettingsPageData,
} from "./helpers/theme-settings-fixtures";

const row = (page: import("@playwright/test").Page, label: string) =>
  page
    .locator(".app-set-row")
    .filter({ has: page.getByText(label, { exact: true }) });

test("Provider Keys rows show the key hint before the added date", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await page.route("**/api/settings/keys", (route) =>
    fulfillJson(route, {
      keys: [
        {
          provider: "ai_gateway",
          created_at: "2026-11-18T12:00:00Z",
          hint: "vck_…9c1e",
        },
        {
          provider: "anthropic",
          created_at: "2026-10-02T12:00:00Z",
          hint: "sk-ant-…4f2a",
        },
      ],
    })
  );
  await page.goto(scopedPath("settings/keys"));
  await expect(row(page, "AI Gateway").locator(".app-set-row-desc")).toHaveText(
    "Billed to your Vercel AI Gateway account · vck_…9c1e · Added Nov 18, 2026"
  );
  await expect(row(page, "Anthropic").locator(".app-set-row-desc")).toHaveText(
    "Claude Code CLI · sk-ant-…4f2a · Added Oct 2, 2026"
  );
  await expect(row(page, "Anthropic").locator(".font-mono")).toHaveText(
    "sk-ant-…4f2a"
  );
});

test("team keys say who last saved a key, and what an unset key falls back to", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTeamSettings(page, "owner");
  await page.route(`**/api/teams/${TEAM.id}/keys`, (route) =>
    fulfillJson(route, {
      keys: [
        {
          provider: "ai_gateway",
          created_at: "2026-10-01T12:00:00Z",
          updated_at: "2026-11-30T12:00:00Z",
          hint: "vck_…71b0",
          updated_by: "Marcus Chen",
        },
      ],
      viewer: { role: "owner", canManage: true },
    })
  );
  await page.goto(`${TEAM_SETTINGS_PATH}/keys`);
  await expect(row(page, "AI Gateway").locator(".app-set-row-desc")).toHaveText(
    "Set for this team · vck_…71b0 · Updated Nov 30, 2026 by Marcus Chen"
  );
  await expect(row(page, "Anthropic").locator(".app-set-row-desc")).toHaveText(
    "Not set · members' personal keys are used"
  );
});

test("Teams rows carry the member count", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await mockSettingsPageData(page);
  await page.route("**/api/integrations/slack/installations", (route) =>
    fulfillJson(route, { installations: [] })
  );
  await page.route("**/api/memberships", (route) =>
    fulfillJson(route, {
      personal: { slug: "alex", name: "Alex", avatarUrl: null },
      teams: [
        {
          id: "t1",
          slug: "acme",
          name: "Acme",
          iconUrl: null,
          role: "owner",
          memberCount: 6,
        },
        {
          id: "t2",
          slug: "solo",
          name: "Solo",
          iconUrl: null,
          role: "admin",
          memberCount: 1,
        },
      ],
    })
  );
  await page.goto(scopedPath("settings/teams"));
  const teams = page.getByRole("list", { name: "Teams" });
  await expect(teams.getByRole("link", { name: /Acme/ })).toContainText(
    "/acme · 6 members"
  );
  await expect(teams.getByRole("link", { name: /Solo/ })).toContainText(
    "/solo · 1 member"
  );
  await expect(
    teams.getByRole("link", { name: /Acme/ }).locator(".app-set-av")
  ).toHaveText("A");
});

test("Mogplex Keys access terms use the chip names", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enableScopedE2EAuth(page);
  await page.goto(scopedPath("settings/mogplex-keys"));
  await expect(page.getByRole("term")).toHaveText([
    "Full access",
    "Automations only",
  ]);
});

test("phone: Connect another account is the last row of the accounts card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enableScopedE2EAuth(page);
  await mockSettingsPageData(
    page,
    [
      {
        id: "inst-1",
        installation_id: 117860437,
        account_login: "acme",
        account_type: "Organization",
        target_type: "Organization",
        repository_count: 1,
        synced_repo_count: 1,
        scope_label: "Org",
        manage_url:
          "https://github.com/organizations/acme/settings/installations/117860437",
        repositories: [],
      },
    ],
    [],
    {
      ...connectedUser,
      github_state: "app_installed_with_synced_repos",
      github_status_label: "Ready",
      github_primary_action: null,
      github_installation_count: 1,
      github_synced_repo_count: 1,
    }
  );
  await page.goto(scopedPath("settings/account"));
  const accounts = page.getByRole("list", { name: "GitHub accounts" });
  const add = accounts.getByRole("link", { name: "Connect another account" });
  await expect(add).toBeVisible();
  await expect(add).toHaveCSS("height", "40px");
  await expect(add.locator("svg")).toBeVisible();
  await expect(accounts.getByRole("listitem").last()).toContainText(
    "Connect another account"
  );
  await expect(page.getByTestId("settings-github-add-install")).toBeHidden();
});
