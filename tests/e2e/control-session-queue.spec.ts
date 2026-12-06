import { expect, test, type Locator } from "@playwright/test";
import type { ControlSessionQueue } from "@/lib/control/session-types";
import { setupControlSidebar } from "./helpers/control-sidebar-fixture";

function queue(overrides: Partial<ControlSessionQueue>): ControlSessionQueue {
  return {
    status: "done",
    displayTitle: "",
    repo: "acme/widgets",
    branch: null,
    pullRequest: null,
    costCents: null,
    startedAt: null,
    ...overrides,
  };
}

async function rowIds(sidebar: Locator) {
  return sidebar
    .locator("[data-control-session-id]")
    .evaluateAll((rows) =>
      rows.map((row) => row.getAttribute("data-control-session-id"))
    );
}

test("session rows show work state and filter chips narrow the queue", async ({
  page,
}) => {
  const { sidebar, sessions } = await setupControlSidebar(page);
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const set = (id: string, overrides: Partial<ControlSessionQueue>) => {
    const session = byId.get(id);
    if (!session) throw new Error(`missing fixture ${id}`);
    session.queue = queue({ displayTitle: session.title, ...overrides });
  };
  set("chat-1", {
    status: "running",
    branch: "fix/one",
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  });
  set("chat-2", {
    status: "ready_for_review",
    pullRequest: {
      number: 741,
      state: "open",
      draft: false,
      checks: "success",
      ready: true,
    },
    costCents: 42,
  });
  set("chat-3", { status: "needs_input" });
  set("chat-4", { status: "failed" });
  const derived = byId.get("chat-5");
  if (!derived) throw new Error("missing fixture chat-5");
  derived.title =
    "Repository: acme/widgets (storefront). Tidy the footer links and";
  derived.queue = queue({ displayTitle: "Tidy the footer links" });
  const unsummarized = byId.get("chat-6");
  if (!unsummarized) throw new Error("missing fixture chat-6");
  unsummarized.title = "Repository: acme/widgets\nTask: Fix the login redirect";
  await page.reload();
  await sidebar.getByRole("button", { name: "Show more" }).click();

  const needsInput = sidebar.getByRole("button", { name: /^Fix 3 / });
  await expect(needsInput).toContainText("Needs input");
  // The board's round marks: a circled "!" for input, a check for review.
  await expect(
    needsInput.locator('[data-session-state="needs_input"][data-mark="warn"]')
  ).toHaveCount(1);
  // Sessions waiting on the operator lead their project group.
  const widgetRow = (await rowIds(sidebar)).find((id) => id !== "other");
  expect(widgetRow).toBe("chat-3");

  const review = sidebar.getByRole("button", { name: /^Fix 2 / });
  await expect(review).toContainText("Ready to review");
  await expect(
    review.locator('[data-session-state="ready_for_review"][data-mark="done"]')
  ).toHaveCount(1);
  await expect(review).toContainText("#741 ✓");
  await expect(review).toContainText("$0.42");
  await expect(review).toHaveAccessibleName(
    /pull request #741, open, checks passed/
  );
  const running = sidebar.getByRole("button", { name: /^Fix 1 / });
  await expect(running).toContainText("Running");
  await expect(running).toContainText("fix/one");
  await expect(running).toContainText(/\b5m\b/);
  await expect(
    sidebar.getByRole("button", { name: /^Tidy the footer links/ })
  ).toBeVisible();
  await expect(
    sidebar.getByRole("button", { name: /^Fix the login redirect/ })
  ).toBeVisible();
  await expect(
    sidebar
      .locator("[data-control-session-id]")
      .filter({ hasText: "Repository:" })
  ).toHaveCount(0);

  const filters = sidebar.getByRole("group", { name: "Filter sessions" });
  const all = filters.getByRole("button", { name: /^All/ });
  const attention = filters.getByRole("button", { name: /^Needs attention/ });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(attention).toContainText("2");

  await attention.click();
  await expect(attention).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => rowIds(sidebar)).toEqual(["chat-3", "chat-4"]);

  await filters.getByRole("button", { name: /^Running/ }).click();
  await expect.poll(() => rowIds(sidebar)).toEqual(["chat-1"]);

  await filters.getByRole("button", { name: /^Ready to review/ }).click();
  await expect.poll(() => rowIds(sidebar)).toEqual(["chat-2"]);

  // The flat list keeps the filter and the needs-input-first ordering.
  await sidebar.getByRole("button", { name: "Sidebar options" }).click();
  await page.getByRole("menuitem", { name: "Organize sidebar" }).hover();
  await page.getByRole("menuitemradio", { name: "In one list" }).click();
  await expect.poll(() => rowIds(sidebar)).toEqual(["chat-2"]);
  await all.click();
  await expect.poll(async () => (await rowIds(sidebar))[0]).toBe("chat-3");
  await expect(sidebar.locator("[data-control-session-id]")).toHaveCount(8);
});

test("a filter with no matching sessions says so", async ({ page }) => {
  const { sidebar } = await setupControlSidebar(page);
  await sidebar
    .getByRole("group", { name: "Filter sessions" })
    .getByRole("button", { name: /^Ready to review/ })
    .click();
  await expect(
    sidebar.getByText("No sessions match this filter.")
  ).toBeVisible();
  await expect(sidebar.locator("[data-control-session-id]")).toHaveCount(0);
});
