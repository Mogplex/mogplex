import { expect, test } from "@playwright/test";
import type { UIMessage } from "ai";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";
import { mockRecoveryChrome } from "./helpers/control-recovery-fixtures";
import { fulfillJson } from "./helpers/automation-control-plane-fixtures";
import { scopedPath } from "./helpers/auth";

const AGENT_PLAN = {
  title: "Refresh welcome",
  steps: [
    { id: "copy", text: "Rewrite the welcome copy", state: "pending" },
    { id: "tests", text: "Run the page tests", state: "pending" },
  ],
  editedBy: "agent",
  updatedAt: "2026-12-01T10:00:00.000Z",
  approvedAt: null,
};

const PLAN_PART = {
  type: "dynamic-tool",
  toolName: "plan_mission",
  toolCallId: "plan-steps",
  state: "output-available",
  input: { objective: AGENT_PLAN.title, steps: AGENT_PLAN.steps },
  output: { status: "ok", plan: AGENT_PLAN, planChange: "steps" },
} as UIMessage["parts"][number];

const STREAM =
  [
    { type: "start" },
    { type: "text-start", id: "t1" },
    { type: "text-delta", id: "t1", delta: "Building from the approved plan." },
    { type: "text-end", id: "t1" },
    { type: "finish" },
  ]
    .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
    .join("") + "data: [DONE]\n\n";

test("operator switches to Plan, edits the plan, and approves it to build", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const chatRequests: Array<{
    mode?: string;
    messages?: Array<{ parts?: Array<{ type: string; text?: string }> }>;
  }> = [];
  await page.route("**/api/control/chat", (route) => {
    chatRequests.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
      body: STREAM,
    });
  });
  const { planRequests } = await mockControlWorkspace(page, "dark", {
    assistantParts: [PLAN_PART],
  });

  // Build is the default; the chip carries the plan's progress.
  const modeChip = page.getByTestId("control-mode-chip");
  await expect(modeChip).toHaveText("Build · 0/2");
  await modeChip.click();
  await expect(modeChip).toHaveText("Plan · 0/2");
  expect(planRequests[0]).toEqual({ sessionId: "task-one", mode: "plan" });

  // In Plan mode the plan card in the conversation offers approval.
  const conversation = page.getByRole("log", { name: "Conversation" });
  // The plan card counts its steps and marks each one's state.
  await expect(
    conversation.getByText("2 steps", { exact: true })
  ).toBeVisible();
  await expect(conversation.locator('[data-step-state="pending"]')).toHaveCount(
    2
  );
  await expect(
    conversation.getByRole("button", { name: "Approve plan and build" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Open plan", exact: true }).click();
  const panel = page.getByTestId("control-plan-panel");
  await expect(panel.getByText("Rewrite the welcome copy")).toBeVisible();
  await expect(panel.getByText("Pending").first()).toBeVisible();

  // Edit inline: change text, reorder from the keyboard, add a step.
  await panel.getByRole("button", { name: "Edit plan" }).click();
  // While edits are open, the conversation card cannot approve the saved plan.
  await expect(
    conversation.getByRole("button", { name: "Approve plan and build" })
  ).toHaveCount(0);
  await panel
    .getByRole("textbox", { name: "Step 1" })
    .fill("Rewrite the welcome heading");
  await panel.getByRole("button", { name: "Move step 2 up" }).focus();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("textbox", { name: "Step 1" })).toHaveValue(
    "Run the page tests"
  );
  await panel.getByRole("button", { name: "Add step" }).click();
  // A blank step blocks Save instead of being dropped on save.
  await expect(panel.getByRole("button", { name: "Save plan" })).toBeDisabled();
  await expect(
    panel.getByText("Fill in or remove empty steps to save.")
  ).toBeVisible();
  await panel
    .getByRole("textbox", { name: "Step 3" })
    .fill("Check the mobile layout");
  await panel.getByRole("button", { name: "Save plan" }).click();

  await expect(panel.getByText("Edited by you")).toBeVisible();
  expect(planRequests.at(-1)).toEqual({
    sessionId: "task-one",
    steps: [
      { id: "tests", text: "Run the page tests", state: "pending" },
      { id: "copy", text: "Rewrite the welcome heading", state: "pending" },
      expect.objectContaining({ text: "Check the mobile layout" }),
    ],
  });
  await expect(modeChip).toHaveText("Plan · 0/3");
  await expect(
    conversation.getByRole("button", { name: "Approve plan and build" })
  ).toBeVisible();

  // Approving flips the session to Build and tells the agent to proceed.
  await panel.getByRole("button", { name: "Approve plan and build" }).click();
  await expect(modeChip).toHaveText("Build · 0/3");
  expect(planRequests.at(-1)).toEqual({
    sessionId: "task-one",
    approve: true,
  });
  await expect.poll(() => chatRequests.length).toBe(1);
  expect(chatRequests[0]?.mode).toBe("run");
  expect(chatRequests[0]?.messages?.at(-1)?.parts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: "text",
        text: "Plan approved. Proceed.",
      }),
    ])
  );
  await expect(panel.getByText("Plan approved", { exact: true })).toBeVisible();
  await expect(
    conversation.getByRole("button", { name: "Approve plan and build" })
  ).toHaveCount(0);
});

test("the mode chip never claims Build before a Plan session's mode loads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await mockControlWorkspace(page, "dark", {
    assistantParts: [PLAN_PART],
    planState: { mode: "plan", plan: AGENT_PLAN },
    planLoadFailures: 1,
  });

  const modeChip = page.getByTestId("control-mode-chip");
  await expect(modeChip).toHaveText("Mode unavailable");
  await page.getByRole("button", { name: "Open plan", exact: true }).click();
  const panel = page.getByTestId("control-plan-panel");
  await expect(panel.getByRole("button", { name: "Edit plan" })).toBeDisabled();
  await expect(
    panel.getByRole("button", { name: "Approve plan and build" })
  ).toHaveCount(0);

  await modeChip.click();
  await expect(modeChip).toHaveText("Plan · 0/2");
  await expect(
    panel.getByRole("button", { name: "Approve plan and build" })
  ).toBeEnabled();
});

test("a new Plan session is created in Plan mode before its first turn", async ({
  page,
}) => {
  await mockRecoveryChrome(page);
  const creates: Array<Record<string, unknown>> = [];
  const stored = {
    id: "plan-start",
    title: "Plan the dark mode work",
    project: "acme/widgets",
    repo_id: "repo-1",
    model_id: null,
    orchestration_run_id: null,
    pinned: false,
    archived: false,
    messages: [] as unknown[],
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
  };
  await page.route("**/api/control/sessions**", (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      creates.push(request.postDataJSON());
      return fulfillJson(route, stored);
    }
    if (request.method() === "PUT") {
      stored.messages = request.postDataJSON().messages ?? [];
      return fulfillJson(route, { session: stored });
    }
    const id = new URL(request.url()).searchParams.get("id");
    return fulfillJson(route, id ? stored : []);
  });
  const planWrites: unknown[] = [];
  await page.route("**/api/control/plan**", (route) => {
    if (route.request().method() === "PUT")
      planWrites.push(route.request().postDataJSON());
    return fulfillJson(route, { mode: "plan", plan: null });
  });
  const chatBodies: Array<Record<string, unknown>> = [];
  await page.route("**/api/control/chat", (route) => {
    chatBodies.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
      body: STREAM,
    });
  });

  await page.goto(scopedPath("control"));
  await page
    .getByPlaceholder("Ask anything or run a command...")
    .fill("Plan the dark mode work");
  const modeChip = page.getByTestId("control-mode-chip");
  await modeChip.click();
  await expect(modeChip).toHaveText("Plan");
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();

  // The mode is part of the create, so no turn can run before it is saved.
  await expect.poll(() => chatBodies.length).toBe(1);
  expect(creates).toEqual([expect.objectContaining({ control_mode: "plan" })]);
  expect(planWrites).toEqual([]);
  expect(chatBodies[0]).toMatchObject({ mode: "plan", scope: "PLAN ONLY" });
  await expect(page.getByTestId("control-mode-chip")).toHaveText("Plan");
});
