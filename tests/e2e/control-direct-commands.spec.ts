import { expect, test } from "@playwright/test";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";
import { fulfillJson } from "./helpers/automation-control-plane-fixtures";

const sse = (events: unknown[]) =>
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");

test("Run tests runs in the sandbox during a turn and lists its exit code under Commands", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const runs: Array<Record<string, unknown>> = [];
  await page.route("**/api/control/commands**", (route) => {
    const request = route.request();
    if (request.method() === "GET")
      return fulfillJson(route, {
        checks: [
          { kind: "typecheck", command: "CI=1 pnpm run typecheck" },
          {
            kind: "lint",
            command: null,
            reason: "No lint script in package.json",
          },
          { kind: "build", command: "CI=1 pnpm run build" },
          { kind: "test", command: "CI=1 pnpm run test" },
        ],
      });
    runs.push(request.postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sse([
        { type: "run", cmdId: "cmd-1" },
        { type: "log", stream: "stdout", data: "Tests: 1 failed, 11 passed\n" },
        { type: "done", exitCode: 1, cwd: "/vercel/sandbox" },
      ]),
    });
  });
  // Hold the agent's turn open: header checks must not wait for it.
  await page.route("**/api/control/chat", () => {});
  await mockControlWorkspace(page);

  await page
    .getByRole("textbox", { name: "Ask for follow-up changes" })
    .fill("Add a unit test");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await page.getByRole("button", { name: "Add action" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Create pull request" })
  ).toHaveAttribute("aria-disabled", "true");
  const lint = page.getByRole("menuitem", { name: "Lint" });
  await expect(lint).toHaveAttribute("aria-disabled", "true");
  await expect(lint).toHaveAttribute("title", "No lint script in package.json");
  const runTests = page.getByRole("menuitem", { name: "Run tests" });
  await expect(runTests).not.toHaveAttribute("aria-disabled", "true");
  await runTests.click();

  await expect(
    page.getByRole("tab", { name: "Commands", exact: true })
  ).toHaveAttribute("aria-selected", "true");
  const output = page.getByTestId("control-terminal-activity");
  const row = output.locator('[data-command-source="operator"]');
  await expect(row).toContainText("CI=1 pnpm run test");
  await expect(row).toContainText("You");
  await expect(row).toContainText("exit 1");
  await expect(row).toContainText("Failed");
  await expect(row).toContainText("Tests: 1 failed, 11 passed");

  expect(runs).toEqual([
    expect.objectContaining({
      sessionId: "task-one",
      sandboxId: "sandbox-one",
      kind: "test",
      command: "CI=1 pnpm run test",
      confirmed: false,
    }),
  ]);
});

test("a custom command flagged as risky waits for confirmation before it runs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const runs: Array<Record<string, unknown>> = [];
  await page.route("**/api/control/commands**", (route) => {
    const request = route.request();
    if (request.method() === "GET") return fulfillJson(route, { checks: [] });
    const body = request.postDataJSON() as Record<string, unknown>;
    runs.push(body);
    if (!body.confirmed)
      return fulfillJson(
        route,
        {
          error:
            "This command looks like it could irreversibly change a remote system.",
          code: "confirmation_required",
        },
        409
      );
    return route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sse([{ type: "done", exitCode: 0, cwd: "/vercel/sandbox" }]),
    });
  });
  await mockControlWorkspace(page);

  await page.getByRole("button", { name: "Add action" }).click();
  await page.getByRole("menuitem", { name: "Run custom command…" }).click();
  await page
    .getByRole("textbox", { name: "Command" })
    .fill("git push --force origin main");
  await page.getByRole("button", { name: "Run", exact: true }).click();

  const dialog = page.getByRole("alertdialog", { name: "Run this command?" });
  await expect(dialog).toContainText("git push --force origin main");
  await expect(page.locator('[data-command-source="operator"]')).toHaveCount(0);
  await dialog.getByRole("button", { name: "Run command" }).click();

  const row = page.locator('[data-command-source="operator"]');
  await expect(row).toContainText("exit 0");
  expect(runs.map((run) => run.confirmed)).toEqual([false, true]);
});
