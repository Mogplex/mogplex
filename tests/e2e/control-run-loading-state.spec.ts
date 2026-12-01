import { expect, test, type Page } from "@playwright/test";
import { scopedPath } from "./helpers/auth";
import { setupControlSidebar } from "./helpers/control-sidebar-fixture";
import type { RunWorkspaceContext } from "@/lib/run-workspace/types";

const runId = "00000000-0000-4000-8000-000000000a01";

const finishedRun: RunWorkspaceContext = {
  runId,
  aiCallId: "call-finished",
  prompt: "Tighten the pricing table spacing",
  status: "success",
  sandboxRecordId: null,
  workingBranch: "fix/pricing-spacing",
  canGuide: false,
  guidance: [],
  repo: {
    id: "repo-1",
    user_id: "user-1",
    full_name: "acme/widgets",
    created_at: "2026-09-05T00:00:00Z",
    default_branch: "main",
    root_directory: null,
  },
};

/** Hold the run snapshot until the test has inspected the loading state. */
async function holdRunSnapshot(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/runs/*/workspace", async (route) => {
    await released;
    await route.fulfill({ json: finishedRun }).catch(() => {});
  });
  await page.route("**/api/runs/*/stream?*", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: `event: run\ndata: ${JSON.stringify(finishedRun)}\n\nevent: replay_complete\ndata: {}\n\n`,
    })
  );
  return release;
}

const entries: Array<{
  name: string;
  path: string;
  prepare?: (page: Page) => Promise<void>;
}> = [
  { name: "a mission link", path: `control?mission=chat-0` },
  {
    name: "a run link",
    path: `control?run=${runId}`,
    prepare: (page) =>
      page.route(`**/api/control/runs/${runId}`, (route) =>
        route.fulfill({ json: { id: "chat-0" } })
      ),
  },
  { name: "a repository link", path: "control?repo=repo-1" },
  { name: "the remembered session", path: "control" },
];

for (const entry of entries) {
  test(`a finished recorded run opened from ${entry.name} never claims the agent is working while it loads`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    const { sessions } = await setupControlSidebar(page);
    sessions[0].external_run_id = runId;
    sessions[0].title = "Pricing table spacing";
    // Newest in its repository, so the repository entry opens it too.
    sessions[0].updated_at = "2026-09-17T16:00:00.000Z";
    const release = await holdRunSnapshot(page);
    await entry.prepare?.(page);

    await page.goto(scopedPath(entry.path));
    const conversation = page.getByTestId("control-external-run");
    await expect(
      conversation.getByRole("heading", { name: "Pricing table spacing" })
    ).toBeVisible();
    await expect(
      conversation.getByRole("status", { name: "Loading run status" })
    ).toBeVisible();
    await expect(
      page.getByText("Agent is working", { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText("Connecting to run…", { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText("Loading request…", { exact: true })
    ).toHaveCount(0);
    await expect(
      conversation.getByRole("status", { name: "Loading conversation" })
    ).toBeVisible();

    release();
    await expect(
      conversation.getByText("Agent finished", { exact: true })
    ).toBeVisible();
    await expect(
      conversation.getByRole("status", { name: "Loading run status" })
    ).toHaveCount(0);
    await expect(
      conversation.getByRole("log", { name: "Conversation" })
    ).toContainText("Tighten the pricing table spacing");
    await expect(
      page.getByText("Agent is working", { exact: true })
    ).toHaveCount(0);
  });
}
