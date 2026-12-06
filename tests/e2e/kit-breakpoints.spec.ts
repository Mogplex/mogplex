// The app has one compact breakpoint: below 1024px is the phone layout. An
// 800px window gets the phone variants (one workspace pane with the view
// strip, the larger search text); 1024px and up gets desktop.
import { expect, test, type Page } from "@playwright/test";
import type { Session } from "@/hooks/session-types";
import type { PaneNode, TreeNode } from "@/hooks/split-panes-types";
import { toSandboxListRecord } from "../../lib/sandbox/collection/_lib/response-shaping";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { fulfillJson } from "./helpers/run-checks-fixtures";

const pane = (id: string, type: PaneNode["type"]): PaneNode => ({
  id,
  type,
  name: id,
  lines: [],
  status: "idle",
});
const tree: TreeNode = {
  id: "root",
  dir: "horizontal",
  sizes: [50, 50],
  children: [pane("chat-one", "agent"), pane("files-one", "files")],
};

async function installWorkspace(page: Page) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  const sessions: Session[] = [
    {
      id: "workspace-one",
      index: 0,
      name: "First workspace",
      color: "green",
      paneTree: tree,
      activeId: "chat-one",
    },
  ];
  await page.addInitScript(
    (state) => {
      if (!localStorage.getItem("mogplex-sessions"))
        localStorage.setItem(
          "mogplex-sessions",
          JSON.stringify({ state, version: 3 })
        );
    },
    { sessions, activeSessionId: "workspace-one" }
  );
}

for (const [width, split] of [
  [800, false],
  [1100, true],
] as const) {
  test(`the workspace is ${split ? "split" : "one pane"} at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await installWorkspace(page);
    await page.goto(scopedPath("projects/workspace"));
    await expect(page.getByTestId("pane-chat-one")).toBeVisible();
    await expect(page.getByTestId("pane-files-one")).toHaveCount(split ? 1 : 0);
    await expect(
      page.getByRole("button", { name: "Files", exact: true })
    ).toHaveCount(split ? 0 : 1);
  });
}

const running = toSandboxListRecord({
  id: "00000000-0000-4000-8000-000000000001",
  repo_id: "acme/widgets",
  user_id: "owner",
  sandbox_id: "provider-one",
  base_branch: "main",
  working_branch: "feature/search",
  status: "running",
  preview_url: null,
  runtime: "node22",
  health_status: "running",
  repos: { full_name: "acme/widgets" },
  created_at: "2026-11-17T00:00:00Z",
  last_active_at: "2026-11-17T00:00:00Z",
});

for (const [width, size] of [
  [800, "15px"],
  [1440, "13px"],
] as const) {
  test(`the sandbox search text is ${size} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await enableScopedE2EAuth(page);
    await page.route("**/api/settings/commit-signing", (route) =>
      fulfillJson(route, {
        available: true,
        configured: true,
        publicKey: "ssh-ed25519 public-test-key",
        fingerprint: "SHA256:picker",
        registered: true,
        registrationStatus: "registered",
      })
    );
    await page.route("**/api/sandbox", (route) =>
      fulfillJson(route, { sandboxes: [running] })
    );
    await page.goto(scopedPath("settings/commit-signing"));
    await page
      .getByRole("button", { name: "Verify signing", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Sandbox to check", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Search sandboxes", exact: true })
    ).toHaveCSS("font-size", size);
  });
}
