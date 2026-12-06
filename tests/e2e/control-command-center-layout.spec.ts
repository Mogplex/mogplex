import { expect, test, type Locator } from "@playwright/test";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";

// Computed sizes retry until the rail has settled; a bounding box read
// mid-transition is null or off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

test("desktop Command Center: 280px session rail, 44px rows, head line, 420px tool panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockControlWorkspace(page);
  const rail = page.getByRole("complementary", {
    name: "Sessions",
    exact: true,
  });
  await expect(rail).toHaveCSS("width", "280px");
  // No drag handle on the rail any more: the width comes from the breakpoint.
  await expect(rail.getByRole("separator")).toHaveCount(0);

  await expect(
    rail.getByRole("button", { name: "Search sessions" })
  ).toBeVisible();
  // The sheet trigger belongs to the phone bar only.
  await expect(
    page.getByRole("button", { name: "Open sessions", exact: true })
  ).toBeHidden();
  const filter = rail.getByRole("button", { name: "All", exact: true });
  await px(filter, "height", 24);
  const project = rail.locator("nav button[aria-expanded]").first();
  await px(project, "height", 28);
  // The project head wears the board's repo book (14px), not a colour dot.
  await px(project.locator('[data-palette-icon="repo"]'), "width", 14);
  await expect(rail.locator("[data-project-mark]")).toHaveCount(0);
  const row = rail.locator("[data-control-session-id]").first();
  await px(row, "height", 44);
  await expect(
    rail.getByRole("button", { name: "Archived sessions" })
  ).toBeVisible();

  const head = page.getByRole("banner");
  await expect(head.getByRole("heading", { level: 1 })).toHaveText(
    /Refresh welcome page/
  );
  await expect(head).toContainText("acme/widgets");
  // The sub line leads with the 12px repo book.
  await px(
    head.locator('.control-head-sub [data-palette-icon="repo"]'),
    "width",
    12
  );
  await expect(head.locator("[data-project-mark]")).toHaveCount(0);
  await expect(head.getByRole("button", { name: "Add action" })).toContainText(
    "Add action"
  );

  // The follow-up composer floats 24px in from the conversation column's
  // sides and 16px above its foot, as a 10px-radius card.
  const column = page.locator(".task-conversation");
  const composer = page.getByTestId("control-composer-dropzone");
  await expect
    .poll(async () => {
      const [c, m] = await Promise.all([
        column.boundingBox(),
        composer.boundingBox(),
      ]);
      return c && m
        ? [
            Math.round(m.x - c.x),
            Math.round(c.x + c.width - (m.x + m.width)),
            Math.round(c.y + c.height - (m.y + m.height)),
          ]
        : null;
    })
    .toEqual([24, 24, 16]);
  await expect(composer).toHaveCSS("border-radius", "10px");
  await expect(page.getByTestId("control-context-meter")).toHaveText(
    /context$/
  );

  // The tool panel opens on Changes beside the conversation; its tabs live
  // in the panel's 40px head and the closed terminal is a 36px strip.
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await expect(panel).toBeVisible();
  await px(panel, "width", 420);
  const changesTab = panel.getByRole("button", {
    name: "Open changes",
    exact: true,
  });
  await expect(changesTab).toHaveAttribute("aria-pressed", "true");
  // The muted count is the live working tree's changed files.
  await expect(changesTab.locator(".app-count")).toHaveText("1");
  await px(panel.locator(".task-tools-head"), "height", 40);
  const planTab = panel.getByRole("button", { name: "Open plan", exact: true });
  await px(planTab, "height", 28);
  await planTab.click();
  await expect(panel).toContainText("Update welcome copy");
  await expect(
    page.getByRole("separator", { name: "Resize task tools" })
  ).toBeVisible();
  const strip = page.locator(".task-terminal-strip");
  await px(strip, "height", 36);
  // Closed, the views are plain buttons; one opens the drawer and takes focus there.
  await expect(strip.getByRole("button", { name: /^Commands/ })).toBeVisible();
  await expect(strip.locator(".task-terminal-summary")).toHaveText(
    /^pnpm test/
  );
  await strip.getByRole("button", { name: "Logs", exact: true }).click();
  const terminal = page.getByRole("region", { name: "Task terminal" });
  await expect(
    terminal.getByRole("tab", { name: "Logs", exact: true })
  ).toBeFocused();
  await terminal.getByRole("button", { name: "Close terminal" }).click();
  await expect(strip).toBeVisible();
  await panel.getByRole("button", { name: "Close task tools" }).click();
  await expect(panel).toBeHidden();
  await head.getByRole("button", { name: "Show task tools" }).click();
  await expect(panel).toContainText("Update welcome copy");
});

test("expanded Files: tree 220px, read-only editor with its change summary, preview docked at 360px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockControlWorkspace(page);
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await panel.getByRole("button", { name: "Open files", exact: true }).click();
  await panel.getByRole("button", { name: "Expand task tools" }).click();
  await expect(
    page.getByRole("textbox", { name: "Ask for follow-up changes" })
  ).toBeHidden();
  const tree = panel.locator(".task-files-tree");
  await px(tree, "width", 220);
  await expect(panel.locator(".task-files-empty")).toHaveText(
    "Select a file to view it."
  );
  const preview = panel.locator('[data-task-pane="preview"]');
  await px(preview, "width", 360);
  await expect(
    preview.getByTitle("Sandbox Preview", { exact: true })
  ).toHaveAttribute("src", "https://preview.example.test/one");
  // The docked column is the panel's one Preview pane, not a second iframe.
  await expect(page.locator('iframe[title="Sandbox Preview"]')).toHaveCount(1);

  // The tree's head is the root path and its two actions; rows are 28px.
  await expect(tree.locator(".file-tree-head")).toHaveText("/");
  await expect(
    tree.getByRole("button", { name: "Refresh files" })
  ).toBeVisible();
  // Creating at the root is the head's menu (kept beside refresh).
  await expect(
    tree.getByRole("button", { name: "New file or folder" })
  ).toBeVisible();
  await expect(tree.getByRole("textbox")).toHaveCount(0);
  const row = tree.getByRole("treeitem", { name: "page.tsx", exact: true });
  await px(row, "height", 28);
  await expect(row).toContainText("M");
  // Status letters and the root path use the mono token.
  await expect(tree.locator(".file-tree-root")).toHaveCSS(
    "font-family",
    /Geist ?Mono/
  );
  await row.click();
  const head = panel.locator(".task-files-head");
  await px(head, "height", 36);
  await expect(head).toHaveText(
    /app\/page\.tsx\s*Modified · \+1 \u22121\s*Read only/
  );
  await expect(tree).toBeVisible();
  await expect(panel.locator(".monaco-editor")).toContainText("Welcome home");

  await panel.getByRole("button", { name: "Restore task tools size" }).click();
  await expect(preview).toBeHidden();
  await expect(tree).toBeHidden();
  await panel.getByRole("button", { name: "Back to files" }).click();
  await expect(tree).toBeVisible();

  // On a phone the tree is a list with 44px rows.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Files", exact: true }).click();
  await px(
    panel.getByRole("treeitem", { name: "app", exact: true }),
    "height",
    44
  );
});

test("expanding on Changes and then opening Files still docks the preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockControlWorkspace(page);
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await panel.getByRole("button", { name: "Expand task tools" }).click();
  await panel.getByRole("button", { name: "Open files", exact: true }).click();
  await px(panel.locator(".task-files-tree"), "width", 220);
  const preview = panel.locator('[data-task-pane="preview"]');
  await px(preview, "width", 360);
  await expect(
    preview.getByTitle("Sandbox Preview", { exact: true })
  ).toHaveAttribute("src", "https://preview.example.test/one");
  // The docked column is the panel's one Preview pane, not a second iframe.
  await expect(page.locator('iframe[title="Sandbox Preview"]')).toHaveCount(1);
});

test("expanded Files keeps the tree first and Preview docked last when Preview was opened first; 200 | 320 below 1280", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await mockControlWorkspace(page);
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await panel
    .getByRole("button", { name: "Open preview", exact: true })
    .click();
  await panel.getByRole("button", { name: "Open files", exact: true }).click();
  await panel.getByRole("button", { name: "Expand task tools" }).click();
  const tree = panel.locator(".task-files-tree");
  const preview = panel.locator('[data-task-pane="preview"]');
  await px(tree, "width", 200);
  await px(preview, "width", 320);
  const [treeBox, previewBox] = await Promise.all([
    tree.boundingBox(),
    preview.boundingBox(),
  ]);
  expect(treeBox!.x).toBeLessThan(previewBox!.x);
});

test("preview: Desktop / Tablet / Phone toggle, address row, stage and footer at desktop and phone widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockControlWorkspace(page);
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await panel
    .getByRole("button", { name: "Open preview", exact: true })
    .click();
  const devices = panel.getByRole("group", { name: "Device" });
  await expect(
    devices.getByRole("button", { name: "Desktop" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    panel.getByRole("textbox", { name: "Preview address" })
  ).toHaveValue("preview.example.test/one");
  await expect(
    panel.getByRole("button", { name: "Reload preview" })
  ).toBeVisible();
  await expect(
    panel.getByRole("link", { name: "Open in a new tab" })
  ).toHaveAttribute("href", "https://preview.example.test/one");
  const frame = panel.getByTestId("preview-stage");
  await devices.getByRole("button", { name: "Phone" }).click();
  await expect(frame).toHaveCSS("max-width", "390px");
  await devices.getByRole("button", { name: "Desktop" }).click();
  await expect(frame).toHaveCSS("max-width", "none");
  const footer = panel.locator(".preview-footer");
  await px(footer, "height", 40);
  await expect(footer.getByTestId("preview-grab-button")).toBeVisible();
  await expect(footer.getByTestId("preview-pause-button")).toBeVisible();
  await expect(footer.getByTestId("preview-stop-button")).toBeVisible();
  // The default 420px panel already wraps the head: devices under the tabs.
  const [deskTabs, deskDevices] = await Promise.all([
    panel.locator(".preview-tabs").boundingBox(),
    devices.boundingBox(),
  ]);
  expect(deskDevices!.y).toBeGreaterThanOrEqual(deskTabs!.y + deskTabs!.height);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).toBeVisible();
  for (const name of ["Reload preview"]) {
    const button = panel.getByRole("button", { name });
    await px(button, "height", 36);
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await expect(
    panel.getByRole("link", { name: "Open in a new tab" })
  ).toBeInViewport({ ratio: 1 });
  await expect(devices.getByRole("button", { name: "Phone" })).toBeInViewport({
    ratio: 1,
  });
  // A narrow pane puts the device toggle on its own row under the tabs.
  const [tabsBox, devicesBox] = await Promise.all([
    panel.locator(".preview-tabs").boundingBox(),
    devices.boundingBox(),
  ]);
  expect(devicesBox!.y).toBeGreaterThanOrEqual(tabsBox!.y + tabsBox!.height);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
});

test("1200px: the session rail narrows to 240px beside the icon rail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await mockControlWorkspace(page);
  const rail = page.getByRole("complementary", {
    name: "Sessions",
    exact: true,
  });
  await expect(rail).toHaveCSS("width", "240px");
});

test("phone Command Center: one 56px chrome bar with the title and New, a Chat / Changes / Terminal strip that never scrolls sideways, sessions in a 320px sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockControlWorkspace(page);
  await expect(
    page.getByRole("complementary", { name: "Sessions", exact: true })
  ).toBeHidden();
  // One bar: the shell chrome names the session and carries New; the
  // session head keeps its h1 for assistive tech but takes no row.
  const chrome = page.locator(".app-chrome");
  await px(chrome, "height", 56);
  await expect(chrome.locator(".app-chrome-title")).toHaveText(
    "Refresh welcome page"
  );
  await expect(
    chrome.getByRole("button", { name: "New session" })
  ).toBeVisible();
  const head = page.getByRole("banner");
  await expect(
    head.getByRole("heading", { level: 1, name: "Refresh welcome page" })
  ).toBeAttached();
  expect((await head.boundingBox())!.height).toBeLessThanOrEqual(1);
  await expect(head.getByRole("button", { name: "Add action" })).toBeHidden();

  // The conversation opens first; the strip under the head switches views.
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await expect(panel).toBeHidden();
  const strip = page.locator(".task-phone-strip");
  await px(strip, "height", 36);
  const views = page.getByRole("group", { name: "Session view" });
  for (const name of ["Chat", /^Changes/, "Terminal"]) {
    await expect(views.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  await expect(views.getByRole("button", { name: "Chat" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(
    views.getByRole("button", { name: /^Changes/ }).locator(".app-count")
  ).toHaveText("1");
  await expect(
    page.getByRole("button", { name: "More options" })
  ).toBeInViewport({ ratio: 1 });
  expect(
    await strip.evaluate((node) => node.scrollWidth <= node.clientWidth)
  ).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
  // The follow-up composer's options stay one row: permission, tools and
  // context collapse to icons, the model name truncates.
  const opts = page.locator(".control-composer--follow .control-composer-opts");
  // Every option fits inside the row (the composer clips, so an overflowing
  // option would hide Send rather than widen the page), and the permission
  // chip is down to its icon.
  await expect
    .poll(() =>
      opts.evaluate((node) => {
        const row = node.getBoundingClientRect();
        return [...node.children]
          .filter((child) => (child as HTMLElement).offsetParent)
          .every((child) => {
            const box = child.getBoundingClientRect();
            return box.left >= row.left - 0.5 && box.right <= row.right + 0.5;
          });
      })
    )
    .toBe(true);
  await expect
    .poll(
      async () =>
        (await opts.getByTitle("Tool permissions").boundingBox())?.width ?? 0
    )
    .toBeLessThanOrEqual(36);
  // The mode chip keeps its word and drops its icon.
  const modeChip = opts.getByTestId("control-mode-chip");
  await expect(modeChip).toHaveText(/Build|Plan/);
  await expect(modeChip.locator("svg")).toBeHidden();

  // Changes is a full-screen view with a back control and every tool as a tab.
  await views.getByRole("button", { name: /^Changes/ }).click();
  await expect(panel).toBeVisible();
  await expect(strip).toBeHidden();
  await expect(
    panel.getByRole("button", { name: "Open changes", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    panel.getByRole("button", { name: "Back to chat" })
  ).toBeFocused();
  await panel.getByRole("button", { name: "Back to chat" }).click();
  await expect(panel).toBeHidden();
  await expect(views.getByRole("button", { name: "Chat" })).toBeFocused();

  // Terminal takes the column too, and the strip steps aside for it.
  await views.getByRole("button", { name: "Terminal" }).click();
  const terminal = page.getByRole("region", { name: "Task terminal" });
  await expect(terminal).toBeVisible();
  await expect(strip).toBeHidden();
  await expect(
    terminal.getByRole("button", { name: "Back to chat" })
  ).toBeFocused();
  await terminal.getByRole("button", { name: "Back to chat" }).click();
  await expect(terminal).toBeHidden();

  // The other tools, the environment views and the head's menus sit in More options.
  await page.getByRole("button", { name: "More options" }).click();
  for (const name of ["Add action", "Open", "Commit & push"])
    await expect(
      page.getByRole("menuitem", { name, exact: true })
    ).toBeVisible();
  await page.getByRole("menuitem", { name: "Add action", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Run tests" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // A row that opens no view hands focus back to the menu's trigger.
  const more = page.getByRole("button", { name: "More options" });
  await more.click();
  await page.getByRole("menuitem", { name: "Copy link", exact: true }).click();
  await expect(more).toBeFocused();

  // Open > Terminal also opens a view, and focus follows it there.
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Open", exact: true }).click();
  await page.getByRole("menuitem", { name: "Terminal", exact: true }).click();
  const openedTerminal = page.getByRole("region", { name: "Task terminal" });
  await expect(
    openedTerminal.getByRole("button", { name: "Back to chat" })
  ).toBeFocused();
  await openedTerminal.getByRole("button", { name: "Back to chat" }).click();
  await page.getByRole("button", { name: "More options" }).click();
  for (const name of [
    "Preview",
    "Review",
    "Files",
    "Plan",
    "Artifacts",
    "Worktrees",
    "Sandboxes",
  ])
    await expect(
      page.getByRole("menuitem", { name, exact: true })
    ).toBeVisible();
  await page.getByRole("menuitem", { name: "Plan" }).click();
  await expect(panel).toContainText("Update welcome copy");
  await expect(
    panel.getByRole("button", { name: "Back to chat" })
  ).toBeFocused();
  await panel.getByRole("button", { name: "Back to chat" }).click();

  // Closing Sandboxes from its own environment tab also hands focus back.
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Sandboxes", exact: true }).click();
  await panel
    .getByRole("group", { name: "Task environment" })
    .getByRole("button", { name: /^Sandboxes,/ })
    .click();
  await expect(panel).toBeHidden();
  await expect(views.getByRole("button", { name: "Chat" })).toBeFocused();

  await strip
    .getByRole("button", { name: "Open sessions", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Sessions", exact: true });
  await expect(sheet).toBeVisible();
  await px(sheet, "width", 320);
  await expect(
    sheet.getByRole("separator", { name: "Resize sheet", includeHidden: true })
  ).toBeHidden();
  await sheet.getByRole("button", { name: /^Review billing flow/ }).click();
  await expect(sheet).toBeHidden();
  await expect(chrome.locator(".app-chrome-title")).toHaveText(
    "Review billing flow"
  );
});

test("320px Command Center: the sessions sheet clamps to the viewport minus the 48px edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockControlWorkspace(page);
  await page
    .locator(".task-phone-strip")
    .getByRole("button", { name: "Open sessions", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Sessions", exact: true });
  await expect(sheet).toBeVisible();
  await px(sheet, "width", 272);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});
