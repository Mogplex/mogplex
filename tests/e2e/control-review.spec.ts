import { expect, test } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
  mockControlSessionBootstrap,
} from "./helpers/automation-control-plane-fixtures";

const NOW = new Date().toISOString();

function runningSandbox() {
  return {
    id: "rec-live",
    user_id: "00000000-0000-4000-8000-000000000001",
    repo_id: "repo-control-default",
    sandbox_id: "sbx_live123",
    base_branch: "main",
    working_branch: "mogplex/agent-live",
    limit_claim_id: null,
    status: "running",
    preview_url: null,
    snapshot_id: null,
    error: null,
    stop_reason: null,
    install_log: null,
    dev_log: null,
    runtime: null,
    terminal_cwd: null,
    root_directory: null,
    created_at: NOW,
    last_active_at: NOW,
    runtime_summary: {
      sandbox_id: "sbx_live123",
      status: "running",
      health_status: "unknown",
      preview_url: null,
      last_health_check_at: null,
      last_preview_http_status: null,
      boot_attempts: 0,
      last_boot_started_at: null,
      last_boot_completed_at: null,
    },
    billing_summary: {
      source: "platform",
      label: "Platform",
      project_id: null,
      team_id: null,
      team_label: null,
    },
    error_summary: {
      current_error: null,
      last_preview_error: null,
      last_boot_error: null,
      display_error: null,
      has_errors: false,
    },
  };
}

const APP_HUNK =
  "@@ -1,2 +1,2 @@\n-const old = 1;\n+const fresh = 2;\n unchanged\n";
const DIFFS: Record<string, string> = {
  "src/app.ts": `diff --git a/src/app.ts b/src/app.ts\nindex 1..2 100644\n--- a/src/app.ts\n+++ b/src/app.ts\n${APP_HUNK}`,
  "docs/new.md":
    "diff --git a/docs/new.md b/docs/new.md\nnew file mode 100644\n--- /dev/null\n+++ b/docs/new.md\n@@ -0,0 +1,2 @@\n+# New\n+doc\n",
};

const STREAM_BODY =
  [
    { type: "start" },
    { type: "text-start", id: "t1" },
    { type: "text-delta", id: "t1", delta: "Done." },
    { type: "text-end", id: "t1" },
    { type: "finish" },
  ]
    .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
    .join("") + "data: [DONE]\n\n";

test("review walks changed files, marks them viewed, reverts a hunk, and sends line comments", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await mockControlSessionBootstrap(page);
  await page.route("**/api/connections", (route) =>
    fulfillJson(route, { connections: [] })
  );
  await page.route("**/api/sandbox", (route) =>
    fulfillJson(route, { sandboxes: [runningSandbox()] })
  );

  const changesWithAppHash = (contentHash: string) => ({
    branch: "mogplex/agent-live",
    baseBranch: "main",
    ahead: 0,
    behind: 0,
    files: [
      {
        path: "src/app.ts",
        status: "modified",
        additions: 1,
        deletions: 1,
        contentHash,
      },
      {
        path: "docs/new.md",
        status: "untracked",
        additions: 2,
        deletions: 0,
        contentHash: "blob-doc",
      },
    ],
  });
  let changes = changesWithAppHash("blob-app-1");
  const posts: Array<Record<string, unknown>> = [];
  await page.route(
    /\/api\/sandbox\/rec-live\/changes(?:\?.*)?$/,
    async (route) => {
      const request = route.request();
      const path = new URL(request.url()).searchParams.get("path");
      if (request.method() === "GET") {
        await route.fulfill({
          json: path ? { path, diff: DIFFS[path] ?? "" } : changes,
        });
        return;
      }
      posts.push(request.postDataJSON() as Record<string, unknown>);
      await route.fulfill({ json: { reverted: ["src/app.ts"], changes } });
    }
  );

  const chatBodies: string[] = [];
  await page.route("**/api/control/chat", (route) => {
    chatBodies.push(route.request().postData() ?? "");
    return route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
      body: STREAM_BODY,
    });
  });

  await page.goto(scopedPath("control"));
  await page.waitForLoadState("networkidle");
  await page
    .getByPlaceholder("Ask anything or run a command...")
    .fill("Rename the constant");
  await page.getByRole("button", { name: "Start session" }).click();

  await page.getByRole("button", { name: "Open review", exact: true }).click();
  const review = page.getByRole("region", { name: "Review changes" });
  const viewedCount = review.getByTestId("review-viewed-count");
  await expect(viewedCount).toHaveText("0 of 2 files viewed");
  await expect(review).toContainText("const fresh = 2;");

  const appViewed = review.getByRole("checkbox", { name: "Viewed src/app.ts" });
  await appViewed.check();
  await expect(viewedCount).toHaveText("1 of 2 files viewed");

  // The agent edits the file again with the same line counts: the next
  // working-tree read reports new content, and the viewed mark clears.
  changes = changesWithAppHash("blob-app-2");
  await review.getByRole("button", { name: "Refresh changes" }).click();
  await expect(viewedCount).toHaveText("0 of 2 files viewed");
  await expect(appViewed).not.toBeChecked();
  await appViewed.check();
  await expect(viewedCount).toHaveText("1 of 2 files viewed");

  // Keyboard: j moves to the next file, v marks it viewed.
  await review.focus();
  await page.keyboard.press("j");
  await expect(
    review.getByRole("region", { name: "Diff for docs/new.md" })
  ).toContainText("# New");
  await page.keyboard.press("v");
  await expect(viewedCount).toHaveText("2 of 2 files viewed");
  await expect(review.getByTestId("review-delivery")).toContainText(
    "All 2 files reviewed"
  );
  await expect(
    review.getByRole("button", { name: "Commit, push & open PR" })
  ).toBeEnabled();
  // New files only revert whole.
  await expect(review.getByTestId("review-hunk-revert")).toHaveCount(0);

  await page.keyboard.press("k");
  const appDiff = review.getByRole("region", { name: "Diff for src/app.ts" });
  await appDiff.getByTestId("review-hunk-revert").click();
  await appDiff.getByTestId("review-hunk-revert-confirm").click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toEqual({
    action: "revert_hunk",
    path: "src/app.ts",
    hunk: APP_HUNK,
  });

  await appDiff
    .getByRole("button", { name: "Comment on line 1 of src/app.ts" })
    .click();
  const editor = review.getByRole("textbox", {
    name: "Comment on line 1 of src/app.ts",
  });
  await expect(editor).toBeVisible();
  await editor.fill("Keep the old name");
  await review.getByRole("button", { name: "Add comment" }).click();
  await expect(review.getByTestId("review-comment")).toHaveText(
    /Keep the old name/
  );

  const chatCount = chatBodies.length;
  await review.getByRole("button", { name: "Send 1 comment" }).click();
  await expect.poll(() => chatBodies.length).toBe(chatCount + 1);
  expect(chatBodies.at(-1)).toContain(
    "In src/app.ts at line 1 (@@ -1,2 +1,2 @@): Keep the old name"
  );
  await expect(review.getByTestId("review-comment")).toHaveCount(0);
  await expect(review).toBeVisible();
});
