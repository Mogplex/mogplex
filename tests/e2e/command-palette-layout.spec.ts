// Board ov-palette: the ⌘K palette is a 640px dialog anchored 56px from the top
// with a 52px input row, 36px rows, no group separators and a key-hint footer.
// Below 1024px it is a full-screen sheet with a back arrow, 44px rows and a
// list that runs to the bottom edge (it used to stop at 300px).
import { expect, test, type Page } from "@playwright/test";
import { mockActivationFlow } from "./helpers/activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";

const PLACEHOLDER = "Search projects, settings, and actions...";

async function openPalette(page: Page) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await page.goto(scopedPath("settings"));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const search = page.getByPlaceholder(PLACEHOLDER);
  // The heading is server-rendered; retry until the shortcut is wired up.
  await expect(async () => {
    if (!(await search.isVisible()))
      await page.keyboard.press("ControlOrMeta+k");
    await expect(search).toBeFocused({ timeout: 1000 });
  }).toPass();
  const dialog = page.getByRole("dialog").filter({ has: search });
  // Measure the settled frame, not the zoom-in.
  await dialog.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished))
  );
  return dialog;
}

async function box(page: Page, selector: string) {
  const rect = await page.locator(selector).first().boundingBox();
  if (!rect) throw new Error(`${selector} is not rendered`);
  return rect;
}

test("desktop: anchored 640px dialog with 36px rows and a hint footer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const dialog = await openPalette(page);

  const frame = await dialog.boundingBox();
  expect(frame).not.toBeNull();
  expect(frame?.y).toBe(56);
  expect(frame?.width).toBe(640);
  expect((frame?.y ?? 0) + (frame?.height ?? 0)).toBeLessThanOrEqual(900 - 16);

  const input = await box(page, '[data-slot="command-input-wrapper"]');
  expect(input.height).toBe(52);
  await expect(page.getByPlaceholder(PLACEHOLDER)).toHaveCSS(
    "font-size",
    "15px"
  );
  await expect(dialog.locator(".mogplex-command-palette-esc")).toBeVisible();

  const row = await box(page, '[data-slot="command-item"]');
  expect(row.height).toBe(36);
  const heading = await box(page, "[cmdk-group-heading]");
  expect(heading.height).toBe(28);

  await expect(dialog.locator('[data-slot="command-separator"]')).toHaveCount(
    0
  );
  const foot = dialog.locator(".mogplex-command-palette-foot");
  await expect(foot).toBeVisible();
  await expect(foot).toHaveText(/Navigate\s*.*Open\s*.*Close/u);

  await expect(
    dialog.getByRole("button", { name: "Close command palette" })
  ).toBeHidden();
});

test("phone: full-screen sheet with a back arrow and 44px rows to the bottom edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await openPalette(page);

  const frame = await dialog.boundingBox();
  expect(frame).toEqual({ x: 0, y: 0, width: 390, height: 844 });

  const input = await box(page, '[data-slot="command-input-wrapper"]');
  expect(input.height).toBe(56);

  const back = dialog.getByRole("button", { name: "Close command palette" });
  const backBox = await back.boundingBox();
  expect(backBox?.width).toBe(44);
  expect(backBox?.height).toBe(44);

  const row = await box(page, '[data-slot="command-item"]');
  expect(row.height).toBe(44);

  const list = await box(page, '[data-slot="command-list"]');
  expect(list.y + list.height).toBe(844);
  await expect(dialog.locator(".mogplex-command-palette-foot")).toBeHidden();
  await expect(dialog.locator(".mogplex-command-palette-esc")).toBeHidden();

  await back.click();
  await expect(dialog).toBeHidden();
});

test("phone: Enter on the back arrow closes without running the selected row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // A session row is highlighted first; selecting it would leave the page.
  await page.route("**/api/control/sessions**", (route) =>
    route.fulfill({
      json: [
        {
          id: "session-1",
          title: "Rate limit public API",
          project: "acme/widgets",
          repo_id: "repo-1",
          pinned: false,
          archived: false,
          created_at: "2026-12-05T00:00:00.000Z",
          updated_at: "2026-12-05T00:00:00.000Z",
        },
      ],
    })
  );
  const dialog = await openPalette(page);
  await expect(
    dialog.getByRole("option", { name: "Rate limit public API" })
  ).toHaveAttribute("aria-selected", "true");
  const path = new URL(page.url()).pathname;

  await dialog.getByRole("button", { name: "Close command palette" }).focus();
  await page.keyboard.press("Enter");

  await expect(dialog).toBeHidden();
  // Selecting the session would route to Command Center; give it time to.
  await expect(
    page.waitForURL(/\/control/u, { timeout: 2000 })
  ).rejects.toThrow();
  expect(new URL(page.url()).pathname).toBe(path);
});
