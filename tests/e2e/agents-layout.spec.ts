import { expect, test } from "@playwright/test";
import { scopedPath } from "./helpers/auth";
import { expectSelectedSegment } from "./helpers/segment-assertions";
import {
  agentAt,
  fulfillJson,
  gridColumns,
  mockAgentsShell,
  pageWidth,
  px,
} from "./helpers/agents-shell-fixtures";

test.describe("Agents on the kit", () => {
  test("desktop roster: shared head with the section tabs, 28px search, 24px category chips, cards three across", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/roster"));

    await expect(
      page.getByRole("heading", { level: 1, name: "Agents" })
    ).toBeVisible();
    const rosterTab = page.getByTestId("subnav-roster");
    await px(rosterTab, "height", 28);
    await expect(rosterTab).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("subnav-memories")).not.toHaveAttribute(
      "aria-current",
      "page"
    );
    await px(page.getByRole("button", { name: "New agent" }), "height", 32);
    await px(page.locator(".app-search"), "height", 28);
    const allTab = page.getByRole("tab", { name: /^All 3$/ });
    await px(allTab, "height", 24);
    await expect(allTab).toHaveAttribute("aria-selected", "true");
    const grid = page
      .getByTestId("agent-roster")
      .locator(".grid")
      .filter({
        has: page.getByText("REVIEWER-1", { exact: true }),
      });
    expect(await gridColumns(grid)).toBe(3);
    await expect(page.getByRole("button", { name: "Run" })).toHaveCount(3);
    // Section tabs carry counts (Memories none); chips only for populated
    // categories; the Last run sort sits beside the search.
    await expect(rosterTab).toHaveText("Roster3");
    await expect(page.getByTestId("subnav-skills")).toHaveText("Skills1");
    await expect(page.getByTestId("subnav-rules")).toHaveText("Rules1");
    await expect(page.getByTestId("subnav-memories")).toHaveText("Memories");
    await expect(
      page.getByRole("tablist", { name: "Agent categories" }).getByRole("tab")
    ).toHaveText([/^All\s*3$/, /^PR Review\s*3$/]);
    await px(page.getByLabel("Sort agents"), "height", 28);
    // Card head: name and one state chip on a single 24px row.
    const head = grid.getByText("REVIEWER-1", { exact: true }).locator("..");
    await px(head, "height", 24);
    await expect(head.getByText("Custom", { exact: true })).toBeVisible();
    await expect(grid.getByTestId("agent-last-run").first()).toHaveText(
      "No runs yet"
    );
  });

  test("edit dialog: 960px over the content pane, identity column beside the prompt, kit controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/roster"));
    await page.getByLabel("Agent actions").first().click();
    await page.getByRole("menuitem", { name: "Edit" }).click();

    const dialog = page.getByRole("dialog", { name: "Edit agent" });
    await px(dialog, "width", 960);
    // Boxes are read once the open zoom has settled at full size.
    await expect
      .poll(async () => (await dialog.boundingBox())?.width ?? 0)
      .toBe(960);
    // Centred over the pane right of the 244px sidebar, not the viewport.
    const box = await dialog.boundingBox();
    expect(Math.round((box?.x ?? 0) + (box?.width ?? 0) / 2)).toBe(
      244 + (1440 - 244) / 2
    );
    // From 1024 to 1279 the sidebar is a forced 64px rail; centre over that.
    const centre = async () => {
      const b = await dialog.boundingBox();
      return Math.round((b?.x ?? 0) + (b?.width ?? 0) / 2);
    };
    await page.setViewportSize({ width: 1152, height: 900 });
    await expect.poll(centre).toBe(64 + (1152 - 64) / 2);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(centre).toBe(244 + (1440 - 244) / 2);
    // Name takes focus, not the AI request (no accent ring on open).
    await expect(page.locator("#agent-name-input")).toBeFocused();
    await px(page.locator("#agent-name-input"), "height", 32);
    await px(page.locator("#agent-category-select"), "height", 32);
    await px(page.locator("#agent-name-input"), "width", 360);
    // The prompt sits in the right column, beside the identity fields.
    const name = await page.locator("#agent-name-input").boundingBox();
    const prompt = await page
      .locator("#agent-system-prompt-input")
      .boundingBox();
    expect(prompt?.x ?? 0).toBeGreaterThanOrEqual(
      (name?.x ?? 0) + (name?.width ?? 0) + 24
    );
    expect(prompt?.height ?? 0).toBeGreaterThanOrEqual(360);
    await expect(dialog.getByTestId("agent-prompt-count")).toHaveText(
      "24 / 50,000"
    );
    // Customize with AI is one row: request, model, action.
    const request = await page
      .getByLabel(/^(Customize|Draft) with AI$/)
      .boundingBox();
    const update = await dialog
      .getByRole("button", { name: "Update with AI" })
      .boundingBox();
    expect(Math.abs((request?.y ?? 0) - (update?.y ?? 0))).toBeLessThan(4);
    // The model trigger shows the short id; the list keeps full names.
    await expect(dialog.getByTestId("agent-ai-model-label")).toHaveText(
      "minimax-m2.7"
    );
    await expect(
      dialog.getByRole("button", { name: "Add skill" })
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Deploy/ })).toHaveCount(0);
    await px(dialog.getByRole("button", { name: "Save" }), "height", 28);
    await px(dialog.getByRole("button", { name: "Cancel" }), "height", 28);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("edit dialog on a phone: a full-screen sheet, and no field takes focus on open", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/roster"));
    await page.getByLabel("Agent actions").first().click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit agent" });
    await expect(dialog).toBeFocused();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
    // Full-screen sheet: back arrow in a 56px head, 40px fields, Cancel and
    // Save sharing the pinned bar.
    await px(dialog, "width", 390);
    await expect(dialog.getByRole("button", { name: "Back" })).toBeVisible();
    await px(dialog.getByRole("heading", { name: "Edit agent" }), "height", 56);
    await px(page.locator("#agent-name-input"), "height", 40);
    const cancel = await dialog
      .getByRole("button", { name: "Cancel" })
      .boundingBox();
    const save = await dialog
      .getByRole("button", { name: "Save" })
      .boundingBox();
    expect(cancel?.height).toBe(40);
    expect(Math.abs((cancel?.width ?? 0) - (save?.width ?? 0))).toBeLessThan(2);
    expect((save?.y ?? 0) + (save?.height ?? 0)).toBeGreaterThan(844 - 20);
  });

  test("a category chip whose last agent is deleted falls back to All", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);
    let agents = [
      agentAt(1),
      agentAt(2),
      { ...agentAt(3), category: "security" },
    ];
    await page.route(
      (url) => url.pathname === "/api/agents",
      (route) => {
        if (route.request().method() === "DELETE") {
          const id = new URL(route.request().url()).searchParams.get("id");
          agents = agents.filter((agent) => agent.id !== id);
          // The second delete also brings a Security agent back.
          if (id === agentAt(2).id) {
            agents = [...agents, { ...agentAt(4), category: "security" }];
          }
          return fulfillJson(route, { ok: true });
        }
        return fulfillJson(route, agents);
      }
    );
    await page.goto(scopedPath("agents/roster"));
    const chips = page.getByRole("tablist", { name: "Agent categories" });
    const security = chips.getByRole("tab", { name: /^Security\s*1$/ });
    await security.click();
    await expect(security).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Agent actions" }).click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await expect(security).toHaveCount(0);
    await expect(chips.getByRole("tab", { name: /^All\s*2$/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.getByText("REVIEWER-1", { exact: true })).toBeVisible();
    // When Security fills again the chip returns, but All stays selected.
    await page
      .locator(".app-panel")
      .filter({ has: page.getByText("REVIEWER-2", { exact: true }) })
      .last()
      .getByRole("button", { name: "Agent actions" })
      .click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await expect(security).toBeVisible();
    await expect(security).toHaveAttribute("aria-selected", "false");
    await expect(chips.getByRole("tab", { name: /^All\s*2$/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("1200 and 390: the card grid goes two-up, then one-up with New agent in the phone chrome", async ({
    page,
  }) => {
    await mockAgentsShell(page);
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto(scopedPath("agents/roster"));
    const grid = page
      .getByTestId("agent-roster")
      .locator(".grid")
      .filter({
        has: page.getByText("REVIEWER-1", { exact: true }),
      });
    expect(await gridColumns(grid)).toBe(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".app-chrome-title")).toHaveText("Agents");
    expect(await gridColumns(grid)).toBe(1);
    // New agent moves from the page head to the phone chrome, in place of the avatar.
    const chromeAction = page.locator(".app-chrome-action");
    await expect(
      chromeAction.getByRole("button", { name: "New agent" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "New agent" })).toHaveCount(
      1
    );
    await px(
      chromeAction.getByRole("button", { name: "New agent" }),
      "height",
      28
    );
    // The section tabs scroll sideways instead of widening the page.
    await expect(page.getByTestId("subnav-memories")).toBeVisible();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });

  test("skills, rules and memories share the head and sit on kit panels", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAgentsShell(page);

    await page.goto(scopedPath("agents/skills"));
    await expect(page.getByTestId("subnav-skills")).toHaveAttribute(
      "aria-current",
      "page"
    );
    // The source switch is the kit's segmented track: 24px segments.
    await px(page.getByRole("tab", { name: "skills.sh" }), "height", 24);
    await expect(page.getByRole("tab", { name: /^Installed/ })).toHaveText(
      /^Installed\s*1$/
    );
    await expectSelectedSegment(page.getByRole("tab", { name: "skills.sh" }));
    const registryRow = page
      .getByTestId("skills-browse")
      .locator(".app-list-row")
      .filter({ hasText: "Review Bot" });
    await px(registryRow, "height", 44);
    await px(
      registryRow.getByRole("button", { name: "Install", exact: true }),
      "height",
      28
    );
    // Name and "source · description" share one baseline on desktop.
    const title = await registryRow
      .locator(".app-list-row-title")
      .boundingBox();
    const sub = await registryRow.locator(".app-list-row-sub").boundingBox();
    expect(Math.abs((title?.y ?? 0) - (sub?.y ?? 0))).toBeLessThan(4);
    // A skill already in the library reads Installed instead of Install.
    const installedRow = page
      .getByTestId("skills-browse")
      .locator(".app-list-row")
      .filter({ hasText: "Deploy checklist" });
    await expect(
      installedRow.getByTestId("skills-registry-installed")
    ).toHaveText("Installed");
    await expect(installedRow.getByRole("button")).toHaveCount(0);
    await page.getByRole("tab", { name: /^Installed/ }).click();
    await expect(page.getByTestId("skill-handle")).toHaveText([
      "$deploy-checklist",
    ]);

    await page.getByTestId("subnav-rules").click();
    await expect(page).toHaveURL(/\/agents\/rules$/);
    await expect(
      page.getByRole("button", { name: "New rule", exact: true })
    ).toBeVisible();
    const rulesLayout = page.getByTestId("rules-layout");
    expect(await gridColumns(rulesLayout)).toBe(2);
    const ruleRow = rulesLayout
      .locator(".app-list-row")
      .filter({ hasText: "Review rules" });
    await px(ruleRow, "height", 44);
    // The list previews prose, not markdown; no delete button on the row.
    await expect(ruleRow.locator(".app-list-row-sub")).toHaveText(
      "Original instructions"
    );
    await expect(ruleRow.getByRole("button")).toHaveCount(0);
    // Desktop opens on the first rule, already editable.
    await expect(ruleRow).toHaveAttribute("aria-current", "true");
    const editor = page.getByTestId("rule-editor");
    await expect(editor).toContainText("used by 2 agents");
    await expect(editor.getByLabel("Title")).toHaveValue("Review rules");
    await expect(editor.getByLabel("Body")).toHaveValue(
      "# Review rules\n\n- **Original** instructions"
    );
    await expect(editor.getByLabel("Body")).toHaveCSS("font-family", /mono/i);
    await expect(
      editor.getByRole("button", { name: "Save", exact: true })
    ).toBeDisabled();
    await editor.getByLabel("Body").fill("Changed");
    await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(editor.getByLabel("Body")).toHaveValue(
      "# Review rules\n\n- **Original** instructions"
    );
    // Delete asks first and names the agents that lose the rule.
    await editor.getByRole("button", { name: "Delete", exact: true }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Delete Review rules?");
    await expect(confirm).toContainText("2 agents use this rule");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(editor).toBeVisible();

    await page.getByTestId("subnav-memories").click();
    await expect(page).toHaveURL(/\/agents\/context$/);
    await px(page.getByRole("group", { name: "Memory scope" }), "height", 28);
    await px(page.getByLabel("Memory project"), "height", 28);
    const factsChip = page.getByRole("button", { name: "Facts 2" });
    await px(factsChip, "height", 24);
    await expect(factsChip).toHaveAttribute("aria-pressed", "true");
    const lane = page.getByTestId("memories-lane");
    await expect(lane).toContainText("Facts");
    // The lane blurb heads the panel; the composer coaches with its own hint.
    await expect(
      lane.getByText(
        "Stable facts and preferences. Injected into every Control turn."
      )
    ).toBeVisible();
    await expect(
      lane.getByText(/keep each one to a sentence or two/)
    ).toBeVisible();
    // Search runs on Enter: no Search button, and no "stored" total in the lede.
    await expect(
      page
        .getByTestId("agent-memories")
        .getByRole("button", { name: "Search", exact: true })
    ).toHaveCount(0);
    await expect(page.getByText(/stored/)).toHaveCount(0);
    // Hairline rows, not boxed cards: the row has no ring of its own.
    const memoryRow = lane.getByTestId("memory-card");
    await expect(memoryRow).toHaveCSS("box-shadow", "none");
    await expect(memoryRow).toHaveCSS("border-top-width", "0px");
    await expect(
      memoryRow.getByRole("button", { name: "Delete memory" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Prune" })).toBeVisible();
    await expect(page.getByTestId("memory-composer")).toHaveCSS(
      "position",
      "sticky"
    );

    // Enter runs the search; emptying the field brings the whole lane back.
    const search = page.getByRole("searchbox", { name: "Search memories" });
    await search.fill("500 lines");
    await expect(memoryRow).toBeVisible();
    await search.press("Enter");
    await expect(
      lane.getByText("No facts memories match these filters.")
    ).toBeVisible();
    await search.fill("");
    await expect(memoryRow).toBeVisible();
  });

  test("phone skills: full-width source switch, search on its own row, installs under the name", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/skills"));
    await expect(
      page
        .locator(".app-chrome-action")
        .getByRole("button", { name: "New skill", exact: true })
    ).toBeVisible();
    const sources = page.getByRole("tablist", { name: "Skill source" });
    await px(sources, "width", 390 - 32);
    const search = page.getByRole("searchbox", { name: "Search skills" });
    const sourceBox = await sources.boundingBox();
    const searchBox = await search.locator("..").boundingBox();
    expect(searchBox?.y ?? 0).toBeGreaterThan(
      (sourceBox?.y ?? 0) + (sourceBox?.height ?? 0)
    );
    expect(Math.round(searchBox?.width ?? 0)).toBe(390 - 32);
    await expect(
      page.getByRole("link", { name: /Browse more at skills\.sh/ })
    ).toBeHidden();
    const row = page
      .getByTestId("skills-browse")
      .locator(".app-list-row")
      .filter({ hasText: "Review Bot" });
    // Under the name: the source and installs; the description is desktop-only.
    await expect(row.getByText("· 42 installs")).toBeVisible();
    await expect(row.getByText("Review incoming pull requests")).toBeHidden();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });

  test("phone memories: toolbar wraps, search takes its row, maintenance follows the lane", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/context"));
    const scope = await page
      .getByRole("group", { name: "Memory scope" })
      .boundingBox();
    const project = await page.getByLabel("Memory project").boundingBox();
    const search = await page
      .getByRole("searchbox", { name: "Search memories" })
      .locator("..")
      .boundingBox();
    // Scope and project share the first row; the search sits under them, full width.
    expect(Math.abs((scope?.y ?? 0) - (project?.y ?? 0))).toBeLessThan(4);
    expect(search?.y ?? 0).toBeGreaterThan((scope?.y ?? 0) + 20);
    expect(search?.width).toBe(390 - 32);
    await expect(
      page.getByRole("button", { name: "Procedures 0" })
    ).toBeVisible();
    await expect(
      page.locator(".app-page-head").getByRole("button", { name: "Prune" })
    ).toHaveCount(0);
    await expect(
      page
        .getByTestId("memories-maintenance")
        .getByRole("button", { name: "Prune" })
    ).toBeVisible();
    // The pinned composer is opaque, so rows scrolling under it stay hidden.
    const composer = page.getByTestId("memory-composer");
    await expect(composer).toBeVisible();
    await expect(composer).not.toHaveCSS("background-image", "none");
    // The project select's chevron stays inside its control.
    const select = await page.getByLabel("Memory project").boundingBox();
    const chevron = await page
      .getByLabel("Memory project")
      .locator("xpath=following-sibling::*[1]")
      .boundingBox();
    expect((chevron?.x ?? 0) + (chevron?.width ?? 0)).toBeLessThanOrEqual(
      (select?.x ?? 0) + (select?.width ?? 0)
    );
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });

  test("phone rules: the list is the screen, the editor opens on its own with a way back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAgentsShell(page);
    await page.goto(scopedPath("agents/rules"));
    expect(await gridColumns(page.getByTestId("rules-layout"))).toBe(1);
    await expect(
      page
        .locator(".app-chrome-action")
        .getByRole("button", { name: "New rule", exact: true })
    ).toBeVisible();
    await expect(page.getByTestId("rule-editor")).toBeHidden();
    const ruleRow = page
      .getByTestId("rules-layout")
      .locator(".app-list-row")
      .filter({ hasText: "Review rules" });
    await ruleRow.click();
    const editor = page.getByTestId("rule-editor");
    await expect(editor).toBeVisible();
    await expect(ruleRow).toBeHidden();
    await px(
      editor.getByRole("button", { name: "Save", exact: true }),
      "height",
      40
    );
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
    await editor.getByRole("button", { name: "Back to rules" }).click();
    await expect(editor).toBeHidden();
    await expect(ruleRow).toBeFocused();
  });
});
