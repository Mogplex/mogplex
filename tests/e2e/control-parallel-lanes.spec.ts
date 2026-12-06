import { expect, test } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
  modelId,
} from "./helpers/automation-control-plane-fixtures";

const otherModel = "anthropic/claude-sonnet-5";

test("starting a session with two parallel lanes opens lane 1 and compares both lanes", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await page.route("**/api/models", (route) =>
    fulfillJson(route, {
      models: [
        { id: modelId, context_length: 128000 },
        { id: otherModel, context_length: 200000 },
      ],
      catalog: [
        { id: modelId, context_length: 128000, is_enabled: true },
        { id: otherModel, context_length: 200000, is_enabled: true },
      ],
      default_model: modelId,
    })
  );
  await page.route("**/api/connections", (route) =>
    fulfillJson(route, { connections: [] })
  );
  await page.route("**/api/repos**", (route) =>
    fulfillJson(route, [
      {
        id: "repo-1",
        full_name: "acme/widgets",
        owner: "acme",
        name: "widgets",
        default_branch: "main",
      },
    ])
  );

  const sessions: Array<Record<string, unknown>> = [];
  const creates: Array<Record<string, unknown>> = [];
  await page.route("**/api/control/sessions**", (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const id = new URL(request.url()).searchParams.get("id");
      return fulfillJson(
        route,
        id ? (sessions.find((entry) => entry.id === id) ?? null) : sessions
      );
    }
    if (request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      const index = sessions.findIndex((entry) => entry.id === body.id);
      sessions[index] = {
        ...sessions[index],
        ...body,
        updated_at: new Date().toISOString(),
      };
      return fulfillJson(route, { ok: true, session: sessions[index] });
    }
    if (request.method() !== "POST") return route.fallback();
    const body = request.postDataJSON() as Record<string, unknown>;
    creates.push(body);
    const record = {
      id: `lane-session-${creates.length}`,
      title: body.title,
      project: body.project ?? null,
      repo_id: body.repo_id ?? null,
      model_id: body.model_id ?? null,
      parallel_group_id: body.parallel_group_id ?? null,
      orchestration_run_id: null,
      pinned: false,
      archived: false,
      created_at: `2026-12-01T10:00:0${creates.length}.000Z`,
      updated_at: `2026-12-01T10:00:0${creates.length}.000Z`,
      messages: [],
    };
    sessions.unshift(record);
    return fulfillJson(route, record);
  });

  const chatBodies: Array<Record<string, unknown>> = [];
  const streamBody =
    [
      { type: "start" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "Working in my own worktree." },
      { type: "text-end", id: "t1" },
      { type: "finish" },
    ]
      .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
      .join("") + "data: [DONE]\n\n";
  await page.route("**/api/control/chat", (route) => {
    chatBodies.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
      body: streamBody,
    });
  });

  const groupRequests: string[] = [];
  await page.route("**/api/control/parallel/*", (route) => {
    const groupId = new URL(route.request().url()).pathname.split("/").pop()!;
    groupRequests.push(groupId);
    const lanes = sessions
      .filter((entry) => entry.parallel_group_id === groupId)
      .sort((left, right) =>
        String(left.created_at).localeCompare(String(right.created_at))
      )
      .map((entry, index) => ({
        sessionId: entry.id,
        lane: index + 1,
        title: entry.title,
        modelId: entry.model_id,
        archived: entry.archived,
        queue: {
          status: index === 0 ? "pr_open" : "running",
          displayTitle: entry.title,
          repo: "acme/widgets",
          branch: index === 0 ? "mogplex/lane-1" : null,
          pullRequest:
            index === 0
              ? {
                  number: 7,
                  state: "open",
                  draft: false,
                  checks: "success",
                  ready: false,
                }
              : null,
          costCents: index === 0 ? 42 : null,
          startedAt: null,
        },
        files:
          index === 0
            ? [{ path: "app/theme.ts", additions: 12, deletions: 3 }]
            : [],
        additions: index === 0 ? 12 : 0,
        deletions: index === 0 ? 3 : 0,
        checks:
          index === 0
            ? {
                headline: "All checks passed",
                verified: true,
                rows: ["typecheck", "lint", "build", "test"].map((kind) => ({
                  kind,
                  status: "passed",
                })),
              }
            : null,
      }));
    return fulfillJson(route, { groupId, lanes });
  });

  await page.goto(scopedPath("control"));
  await expect(
    page.getByRole("heading", { name: "New session", exact: true })
  ).toBeVisible();

  const parallel = page.getByRole("group", { name: "Parallel sessions" });
  await expect(parallel.getByText("1 session")).toBeVisible();
  await parallel
    .getByRole("button", { name: "Add a parallel session" })
    .click();
  await expect(page.getByTestId("parallel-lane-count")).toHaveText(
    "2 sessions"
  );
  // No cap on lanes; the cost is stated before Start instead.
  await expect(page.getByTestId("parallel-lanes-cost")).toHaveText(
    "2 agent runs will start now, each billed separately."
  );
  // Lane 2 gets its own model through the same model chip.
  const lane2 = page.getByRole("group", { name: "Lane 2 model" });
  await lane2.getByRole("button", { name: modelId.split("/").pop() }).click();
  await page.getByRole("button", { name: otherModel }).click();
  await expect(
    lane2.getByRole("button", { name: otherModel.split("/").pop() })
  ).toBeVisible();

  await page
    .getByPlaceholder("Ask anything or run a command...")
    .fill("Add a dark mode toggle");
  await page.getByRole("button", { name: "Start 2 sessions" }).click();

  // Lane 1 opens; lane 2 was created in the same group and its turn queued.
  await expect(page.getByTestId("parallel-lane-chip")).toHaveText(
    /Lane 1 of 2/
  );
  // Below 1024 the chip moves from the hidden session head to the view strip.
  const desktopSize = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.locator(".task-phone-strip").getByTestId("parallel-lane-chip")
  ).toBeInViewport();
  await expect(page.getByTestId("parallel-lane-chip")).toHaveCount(1);
  if (desktopSize) await page.setViewportSize(desktopSize);
  await expect(
    page.getByRole("banner").getByTestId("parallel-lane-chip")
  ).toBeVisible();
  expect(creates).toHaveLength(2);
  const groupId = creates[0].parallel_group_id;
  expect(groupId).toMatch(/^[0-9a-f-]{36}$/);
  expect(creates[1]).toMatchObject({
    parallel_group_id: groupId,
    model_id: otherModel,
  });
  expect(creates[0]).toMatchObject({ model_id: modelId });
  await expect.poll(() => chatBodies.length).toBe(2);
  expect(chatBodies.map((body) => [body.conversationId, body.model])).toEqual(
    expect.arrayContaining([
      ["lane-session-1", modelId],
      ["lane-session-2", otherModel],
    ])
  );

  // The sidebar folds both lanes under one parent row, open on the selection.
  const sidebar = page.getByRole("complementary", { name: "Sessions" });
  const laneGroup = sidebar.getByTestId("parallel-lane-group");
  await expect(laneGroup.getByText("2 parallel sessions")).toBeVisible();
  await expect(
    laneGroup.getByRole("button", { name: /parallel sessions/ })
  ).toHaveAttribute("aria-expanded", "true");
  await expect(laneGroup.locator("[data-control-session-id]")).toHaveCount(2);

  await page.getByTestId("parallel-lane-chip").click();
  await page.getByRole("menuitem", { name: "Compare lanes" }).click();
  const compare = page.getByRole("dialog", { name: "Compare lanes" });
  await expect(compare).toBeVisible();
  const cards = compare.getByTestId("parallel-lane-card");
  await expect(cards).toHaveCount(2);
  const first = compare.getByRole("region", { name: "Lane 1" });
  await expect(first.getByText("This session")).toBeVisible();
  await expect(first.getByText("PR open")).toBeVisible();
  await expect(first.getByText("mogplex/lane-1")).toBeVisible();
  await expect(first.getByText("$0.42")).toBeVisible();
  await expect(
    first.getByRole("link", { name: /pull request #7/ })
  ).toHaveAttribute("href", "https://github.com/acme/widgets/pull/7");
  await expect(first.getByText("All checks passed")).toBeVisible();
  await expect(first.getByText("app/theme.ts")).toBeVisible();
  const second = compare.getByRole("region", { name: "Lane 2" });
  await expect(second.getByText("Running")).toBeVisible();
  await expect(second.getByText("claude-sonnet-5")).toBeVisible();
  await expect(second.getByText("No changes recorded")).toBeVisible();
  expect(groupRequests.every((id) => id === groupId)).toBe(true);

  // "Keep" asks first and names what happens to the other lane's work.
  await first.getByRole("button", { name: "Keep lane 1" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Lane 2 will move to the archive");
  await expect(confirm).toContainText(
    "worktrees, branches, and sandbox files stay"
  );
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();

  await second.getByRole("button", { name: "Open lane 2" }).click();
  await expect(compare).toBeHidden();
  await expect(page.getByTestId("parallel-lane-chip")).toHaveText(
    /Lane 2 of 2/
  );
});
