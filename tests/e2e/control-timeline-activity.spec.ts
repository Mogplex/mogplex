import { expect, test } from "@playwright/test";
import type { UIMessage } from "ai";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
  mockControlSessionBootstrap,
} from "./helpers/automation-control-plane-fixtures";

const PATCH = [
  "diff --git a/app/page.tsx b/app/page.tsx",
  "--- a/app/page.tsx",
  "+++ b/app/page.tsx",
  "@@ -1 +1 @@",
  "-export const title = 'Old'",
  "+export const title = 'New'",
].join("\n");

const TEST_OUTPUT = Array.from(
  { length: 20 },
  (_, index) => `test line ${index + 1}`
).join("\n");

const REPORT = Array.from(
  { length: 40 },
  (_, index) => `Report paragraph ${index + 1} explains one finding.`
).join("\n\n");

test("finished tool work renders as one collapsed activity line that expands into commands and edits", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await mockControlSessionBootstrap(page);
  const sessionId = "00000000-0000-4000-8000-000000000079";
  const messages: UIMessage[] = [
    {
      id: "request",
      role: "user",
      parts: [{ type: "text", text: "Rename the page title" }],
    },
    {
      id: "response",
      role: "assistant",
      parts: [
        {
          type: "tool-read_file",
          toolCallId: "read-page",
          state: "output-available",
          input: { path: "app/page.tsx" },
          output: { content: "export const title = 'Old'" },
        },
        {
          type: "tool-read_file",
          toolCallId: "read-layout",
          state: "output-available",
          input: { path: "app/layout.tsx" },
          output: { content: "layout" },
        },
        {
          type: "tool-edit_file",
          toolCallId: "edit-page",
          state: "output-available",
          input: { path: "app/page.tsx" },
          output: { ok: true, diff: PATCH },
        },
        {
          type: "tool-run_command",
          toolCallId: "tests",
          state: "output-available",
          input: { command: "pnpm test" },
          output: { stdout: TEST_OUTPUT, stderr: "", exitCode: 0 },
        },
        { type: "text", text: REPORT },
      ],
    },
  ];
  const session = {
    id: sessionId,
    title: "Rename title",
    project: "acme/widgets",
    repo_id: "repo-control-default",
    model_id: null,
    orchestration_run_id: null,
    pinned: false,
    archived: false,
    messages,
    created_at: "2026-11-02T12:00:00Z",
    updated_at: "2026-11-02T12:00:00Z",
  };
  await page.route("**/api/control/sessions**", (route) =>
    fulfillJson(
      route,
      new URL(route.request().url()).searchParams.has("id")
        ? session
        : [session]
    )
  );
  await page.route("**/api/control/turns?**", (route) =>
    fulfillJson(route, { sessionId, messages, call: null })
  );
  await page.goto(`${scopedPath("control")}?mission=${sessionId}`);
  const conversation = page.getByRole("log", { name: "Conversation" });

  const groups = conversation.getByTestId("activity-group");
  await expect(groups).toHaveCount(1);
  const toggle = groups.getByRole("button", {
    name: /Read 2 files · Ran 1 command · Edited 1 file/,
  });
  await expect(toggle).toContainText("Complete");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(conversation.getByTestId("tool-activity").first()).toBeHidden();
  // Collapsed, the group still shows its last command's card under the row.
  const pinned = groups.locator(".control-activity-pinned");
  await expect(pinned.getByTestId("command-block")).toContainText("pnpm test");
  await expect(pinned.getByTestId("command-block")).toContainText("exit 0");

  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(pinned).toHaveCount(0);
  const command = groups
    .locator(".control-activity-list")
    .getByTestId("command-block");
  await expect(command).toBeVisible();
  await expect(command).toContainText("pnpm test");
  await expect(command).toContainText("exit 0");
  await expect(command).toContainText("test line 12");
  await expect(command).not.toContainText("test line 13");
  await command.getByRole("button", { name: "Show all 20 lines" }).click();
  await expect(command).toContainText("test line 20");

  const edit = groups
    .getByTestId("tool-activity")
    .filter({ hasText: "Editing file" });
  await expect(edit).toContainText("app/page.tsx");
  await expect(edit).toContainText("+1 −1");
  // The latest request's patch is open inline once the group is expanded.
  await expect(edit.locator("diffs-container")).toBeVisible();

  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(command).toBeHidden();
  await expect(pinned.getByTestId("command-block")).toBeVisible();

  // The run's changed files sit inline in the timeline with Review.
  const changes = conversation.getByRole("region", { name: "Changed files" });
  await expect(changes).toContainText("1 file changed");
  await expect(changes.getByRole("listitem")).toHaveCount(1);
  await expect(changes.getByRole("listitem")).toContainText("app/page.tsx");
  await expect(changes.getByRole("listitem")).toContainText("+1 −1");
  await expect(changes.getByLabel("Modified")).toHaveText("M");
  await changes.getByRole("button", { name: "Review", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open changes", exact: true })
  ).toHaveAttribute("aria-pressed", "true");

  const report = conversation.getByTestId("assistant-report");
  const showFull = report.getByRole("button", { name: "Show full report" });
  await expect(showFull).toHaveAttribute("aria-expanded", "false");
  const clampedHeight = (await report.boundingBox())?.height ?? 0;
  expect(clampedHeight).toBeLessThan(560);
  await showFull.click();
  await expect(
    report.getByRole("button", { name: "Show less" })
  ).toHaveAttribute("aria-expanded", "true");
  await expect(report.getByText("Report paragraph 40")).toBeVisible();
  expect((await report.boundingBox())?.height ?? 0).toBeGreaterThan(
    clampedHeight
  );
});
