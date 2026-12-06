// Board ov-palette rows: sentence-case group labels, a 16px line icon on every
// row (the destination's nav glyph on Navigate rows), the repository at the
// right of session rows, status icons on running rows, and Open docs.
import { expect, test, type Page } from "@playwright/test";
import {
  connectedUser,
  mockProjectsDashboard,
  syncedRepo,
} from "./helpers/activation-fixtures";
import { openPalette } from "./helpers/command-palette-open";
import { buildSandboxFixture } from "./helpers/sandbox-fixtures";

async function mockSessions(page: Page) {
  await page.route("**/api/control/sessions**", (route) =>
    route.fulfill({
      json: [
        {
          id: "session-1",
          title: "Rate limit public API",
          project: "Mogplex/mogplex",
          repo_id: "repo-1",
          pinned: false,
          archived: false,
          created_at: "2026-12-05T00:00:00.000Z",
          updated_at: "2026-12-05T00:00:00.000Z",
        },
      ],
    })
  );
}

test("rows carry line icons, sentence-case groups and the session's repository", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSessions(page);
  const dialog = await openPalette(page);

  const headings = await dialog
    .locator("[cmdk-group-heading]")
    .allTextContents();
  expect(headings).toContain("Quick actions");
  expect(headings).toContain("Navigate");
  for (const heading of headings) {
    // Sentence case: only the first word is capitalised.
    expect(heading.split(" ").slice(1).join(" ")).toBe(
      heading.split(" ").slice(1).join(" ").toLowerCase()
    );
  }
  await expect(
    dialog.getByRole("option", { name: "Toggle theme" })
  ).toBeVisible();

  // Every row leads with a glyph instead of a text symbol.
  for (const option of await dialog.getByRole("option").all()) {
    await expect(
      option.locator("svg, span[aria-hidden='true']").first()
    ).toBeAttached();
    await expect(option).not.toContainText(/[◻★■◈↻◐⌨→◉▣]/u);
  }

  const session = dialog.getByRole("option", { name: /Rate limit public API/ });
  await expect(session.locator('[data-nav-icon="control"]')).toHaveCSS(
    "width",
    "16px"
  );
  await expect(session).toContainText("Mogplex/mogplex");

  await expect(
    dialog
      .getByRole("option", { name: "Automations", exact: true })
      .locator('[data-nav-icon="automations"]')
  ).toBeVisible();
  await expect(
    dialog
      .getByRole("option", { name: "Skills", exact: true })
      .locator('[data-nav-icon="agents"]')
  ).toBeVisible();
  await expect(
    dialog
      .getByRole("option", { name: "Sync GitHub" })
      .locator('[data-palette-icon="refresh"]')
  ).toBeVisible();
});

test("Open docs opens the documentation in a new tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .context()
    .route("https://docs.mogplex.com/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Docs</h1>" })
    );
  const dialog = await openPalette(page);

  const docs = dialog.getByRole("option", { name: "Open docs" });
  await expect(docs.locator('[data-palette-icon="external"]')).toBeVisible();
  const popup = page.waitForEvent("popup");
  await docs.click();
  expect((await popup).url()).toBe("https://docs.mogplex.com/");
  await expect(dialog).toBeHidden();
});

test("running rows show the status icon, with Running beside an open workspace", async ({
  page,
}) => {
  // Phone width, where the shared dialog's 20px icon utilities apply.
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await openPalette(page, {
    path: "sandboxes",
    setup: (target) =>
      mockProjectsDashboard(target, {
        user: connectedUser,
        repos: [syncedRepo],
        sandboxes: [buildSandboxFixture({ repoId: syncedRepo.id })],
      }),
  });

  const workspace = dialog.getByRole("option", {
    name: new RegExp(`Open workspace · ${syncedRepo.full_name}`),
  });
  await expect(workspace.locator('[data-palette-icon="repo"]')).toBeVisible();
  await expect(workspace.getByRole("status")).toHaveText("Running");
  await expect(workspace.locator('svg[data-state="run"]')).toBeVisible();

  const preview = dialog
    .locator("[cmdk-group]")
    .filter({ hasText: "Running previews" })
    .getByRole("option")
    .first();
  const glyph = preview.getByRole("img", { name: "Running" });
  await expect(glyph).toHaveCSS("width", "16px");
  await expect(workspace.locator('svg[data-state="run"]')).toHaveCSS(
    "width",
    "12px"
  );
});
