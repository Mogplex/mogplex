import { expect, test } from "@playwright/test";
import {
  connectedUser,
  mockProjectsDashboard,
  syncedRepo,
} from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";
import { legacyWorkspaceOffURL } from "./helpers/legacy-off";

// Each retired route must land on its canonical page and keep the caller's
// query, so bookmarks and links in old notifications keep working.
const REDIRECTS: Array<{ from: string; to: string }> = [
  {
    from: "triggers?installation=42",
    to: "automations?installation=42&view=triggers",
  },
  { from: "assignments", to: "automations?view=assignments" },
  {
    from: "workflows?tab=runs&flow=flow-1",
    to: "automations?tab=runs&flow=flow-1",
  },
  { from: "flows?flow=flow-1", to: "automations?flow=flow-1" },
  { from: "observe?view=attention", to: "observability?view=attention" },
  { from: "library?tab=rules", to: "agents/rules" },
  { from: "primitives?tab=context", to: "agents/context" },
  {
    from: "settings/mcp?server=github",
    to: "connections?server=github&tab=mcp",
  },
];

for (const { from, to } of REDIRECTS) {
  test(`should redirect /${from} to /${to}`, async ({ page }) => {
    await enableScopedE2EAuth(page);
    await page.goto(scopedPath(from));
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegExp(scopedPath(to))}$`)
    );
  });
}

test.describe("with the legacy workspace flag off", () => {
  test.use({ baseURL: legacyWorkspaceOffURL });

  test("should send /projects/workspace to Command Center with repo and run", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.route("**/api/control/runs/**", (route) =>
      route.fulfill({ status: 404, json: { error: "Run not found" } })
    );
    await page.goto(
      scopedPath("projects/workspace?repo=repo-1&run=run-9&pane=terminal")
    );
    await expect(page).toHaveURL(
      new RegExp(
        `${escapeRegExp(scopedPath("control?repo=repo-1&run=run-9"))}$`
      )
    );
  });

  test("should send a bare /projects/workspace to Command Center", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.goto(scopedPath("projects/workspace"));
    await expect(page).toHaveURL(new RegExp(`${scopedPath("control")}$`));
  });

  test("should leave the Workspace entry out of the command palette", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.goto(scopedPath("automations?view=assignments"));
    await page.keyboard.press("ControlOrMeta+k");
    const search = page.getByPlaceholder(
      "Search projects, settings, and actions..."
    );
    await expect(search).toBeFocused();
    await search.fill("go to");
    await expect(
      page.getByRole("option", { name: "Command Center", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: "Workspace", exact: true })
    ).toHaveCount(0);
  });

  test("should open a repository from the palette in Command Center", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await mockProjectsDashboard(page, {
      user: connectedUser,
      repos: [syncedRepo],
      sandboxes: [],
    });
    await page.goto(scopedPath("automations?view=assignments"));
    await page.keyboard.press("ControlOrMeta+k");
    await page
      .getByPlaceholder("Search projects, settings, and actions...")
      .fill(syncedRepo.full_name);
    await page
      .getByRole("option", {
        name: new RegExp(
          `Open workspace.*${escapeRegExp(syncedRepo.full_name)}`
        ),
      })
      .click();
    await expect(page).toHaveURL(
      new RegExp(
        `${escapeRegExp(scopedPath(`control?repo=${syncedRepo.id}`))}$`
      )
    );
  });

  test("should open a sandbox's health in Command Center bound to that sandbox", async ({
    page,
  }) => {
    const { sessions } = await mockControlWorkspace(page);
    sessions[1].updated_at = "2026-10-10T13:00:00Z";
    await page.goto(
      scopedPath(
        "projects/workspace?repo=repo-widgets&sandbox=sandbox-two&view=health"
      )
    );
    await expect(page).toHaveURL(/\/control\?.*sandbox=sandbox-two/);
    await expect(page).toHaveURL(/view=health/);
    const card = page.getByRole("region", { name: "Sandbox runtime-two" });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Selected context");
    await expect(
      page.getByRole("region", { name: "Sandbox runtime-one" })
    ).not.toContainText("Selected context");
  });

  test("should open a sandbox's preview in Command Center bound to that sandbox", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    const { sessions } = await mockControlWorkspace(page);
    sessions[1].updated_at = "2026-10-10T13:00:00Z";
    await page.goto(
      scopedPath("projects/workspace?repo=repo-widgets&sandbox=sandbox-two")
    );
    const panel = page.getByRole("complementary", { name: "Task tools" });
    await expect(
      panel.getByTitle("Sandbox Preview", { exact: true })
    ).toHaveAttribute("src", "https://preview.example.test/two");
  });
});

test("should keep serving the legacy workspace and its palette entry while the flag is on", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await page.goto(scopedPath("automations?view=assignments"));
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .getByPlaceholder("Search projects, settings, and actions...")
    .fill("go to");
  await page.getByRole("option", { name: "Workspace", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`${scopedPath("projects/workspace")}$`)
  );
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
