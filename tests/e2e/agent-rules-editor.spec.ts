import { expect, test, type Page } from "@playwright/test";
import { scopedPath } from "./helpers/auth";
import { fulfillJson, mockAgentsShell } from "./helpers/agents-shell-fixtures";

type Rule = { id: string; name: string; content: string; type: string };

// A rules API that keeps what the page writes, so success paths can be read back.
async function mockRules(page: Page, initial: Rule[]) {
  const state = { rules: [...initial], puts: [] as unknown[], posts: 0 };
  await page.route("**/api/rules**", async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === "GET") return fulfillJson(route, state.rules);
    if (method === "PUT") {
      const body = request.postDataJSON() as Rule;
      state.puts.push(body);
      // Slow enough to see the form locked while it saves.
      await new Promise((resolve) => setTimeout(resolve, 300));
      state.rules = state.rules.map((rule) =>
        rule.id === body.id
          ? { ...rule, name: body.name, content: body.content }
          : rule
      );
      return fulfillJson(
        route,
        state.rules.find((rule) => rule.id === body.id)
      );
    }
    if (method === "POST") {
      state.posts += 1;
      // Slow enough for a second Enter to land while the first is in flight.
      await new Promise((resolve) => setTimeout(resolve, 300));
      const body = request.postDataJSON() as Rule;
      const created = { ...body, id: `rule-${state.rules.length + 10}` };
      state.rules = [...state.rules, created];
      return fulfillJson(route, created);
    }
    const id = new URL(request.url()).searchParams.get("id");
    state.rules = state.rules.filter((rule) => rule.id !== id);
    return fulfillJson(route, { ok: true });
  });
  return state;
}

const first: Rule = {
  id: "rule-1",
  name: "review.md",
  content: "Review every PR.",
  type: "rules",
};
const second: Rule = {
  id: "rule-2",
  name: "commits.md",
  content: "Conventional commits.",
  type: "rules",
};
const third: Rule = {
  id: "rule-3",
  name: "limits.md",
  content: "Files stay under 500 lines.",
  type: "rules",
};

test.describe("Rules editor", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);
  });

  test("should save the title with the body and settle the form", async ({
    page,
  }) => {
    const api = await mockRules(page, [first, second]);
    await page.goto(scopedPath("agents/rules"));
    const editor = page.getByTestId("rule-editor");
    await editor.getByLabel("Title").fill("review-policy.md");
    await editor.getByLabel("Body").fill("Review every PR twice.");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor.getByLabel("Title")).toBeDisabled();
    await expect(editor.getByLabel("Body")).toBeDisabled();
    await expect(
      editor.getByRole("button", { name: "Save", exact: true })
    ).toBeDisabled();
    expect(api.puts).toEqual([
      {
        id: "rule-1",
        table: "agent_rules",
        name: "review-policy.md",
        content: "Review every PR twice.",
      },
    ]);
    await expect(
      page
        .getByTestId("rules-layout")
        .locator(".app-list-row")
        .filter({ hasText: "review-policy.md" })
    ).toHaveAttribute("aria-current", "true");
  });

  test("should move to the next rule after a delete, then to the empty state", async ({
    page,
  }) => {
    await mockRules(page, [first, second]);
    await page.goto(scopedPath("agents/rules"));
    const editor = page.getByTestId("rule-editor");
    const confirmDelete = async () => {
      await editor.getByRole("button", { name: "Delete", exact: true }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete rule" })
        .click();
    };
    await confirmDelete();
    await expect(page.getByText("review.md", { exact: true })).toHaveCount(0);
    await expect(editor.getByLabel("Title")).toHaveValue("commits.md");
    await expect(
      page.getByRole("heading", { name: "commits.md" })
    ).toBeFocused();
    await confirmDelete();
    await expect(
      page.getByText("No rules yet.", { exact: true })
    ).toBeVisible();
    await expect(editor).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "New rule", exact: true })
    ).toBeFocused();
  });

  test("should reopen the adjacent rule after deleting the last one on desktop", async ({
    page,
  }) => {
    await mockRules(page, [first, second, third]);
    await page.goto(scopedPath("agents/rules"));
    await page
      .getByTestId("rules-layout")
      .locator(".app-list-row")
      .filter({ hasText: "limits.md" })
      .click();
    const editor = page.getByTestId("rule-editor");
    await editor.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete rule" })
      .click();
    await expect(editor.getByLabel("Title")).toHaveValue("commits.md");
    await expect(
      page
        .getByTestId("rules-layout")
        .locator(".app-list-row")
        .filter({ hasText: "commits.md" })
    ).toHaveAttribute("aria-current", "true");
  });

  test("should open a newly created rule in the editor", async ({ page }) => {
    const api = await mockRules(page, [first]);
    await page.goto(scopedPath("agents/rules"));
    await page.getByRole("button", { name: "New rule", exact: true }).click();
    await page.getByPlaceholder("rule-name.md").fill("naming.md");
    // While the first request is in flight the form is locked, so a second
    // Enter or a Create click cannot add the rule twice.
    await page.getByPlaceholder("rule-name.md").press("Enter");
    await expect(
      page.getByRole("button", { name: "Create", exact: true })
    ).toBeDisabled();
    await expect(page.getByPlaceholder("rule-name.md")).toBeDisabled();
    const editor = page.getByTestId("rule-editor");
    await expect(editor.getByLabel("Title")).toHaveValue("naming.md");
    await expect(editor.getByLabel("Body")).toHaveValue("# naming.md\n\n");
    expect(api.posts).toBe(1);
    await expect(
      page.getByRole("heading", { name: "naming.md" })
    ).toBeFocused();
  });

  test("should take focus to the editor when a rule is opened on a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockRules(page, [first, second]);
    await page.goto(scopedPath("agents/rules"));
    // Nothing is current while the list stands alone.
    await expect(
      page.getByTestId("rules-layout").locator(".app-list-row").first()
    ).toBeVisible();
    await expect(
      page.getByTestId("rules-layout").locator('[aria-current="true"]')
    ).toHaveCount(0);
    await page
      .getByTestId("rules-layout")
      .locator(".app-list-row")
      .filter({ hasText: "commits.md" })
      .click();
    await expect(
      page.getByRole("heading", { name: "commits.md" })
    ).toBeFocused();
    // Deleting it returns to the list with focus on the remaining row.
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete rule" })
      .click();
    await expect(
      page
        .getByTestId("rules-layout")
        .locator(".app-list-row")
        .filter({ hasText: "review.md" })
    ).toBeFocused();
    // A new rule opens in the editor with focus on its heading.
    await page.getByRole("button", { name: "New rule", exact: true }).click();
    await page.getByPlaceholder("rule-name.md").fill("naming.md");
    await page.getByPlaceholder("rule-name.md").press("Enter");
    await expect(
      page.getByRole("heading", { name: "naming.md" })
    ).toBeFocused();
  });
});
