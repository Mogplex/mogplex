import { expect, type Page } from "@playwright/test";
import { mockActivationFlow } from "./activation-fixtures";
import { enableScopedE2EAuth, scopedPath } from "./auth";

export const PLACEHOLDER = "Search projects, settings, and actions...";

/**
 * Opens the ⌘K palette once the page has hydrated and resolves to the settled
 * dialog. `setup` runs after the default mocks, so its routes take precedence.
 */
export async function openPalette(
  page: Page,
  {
    path = "settings",
    setup,
  }: { path?: string; setup?: (page: Page) => Promise<void> } = {}
) {
  await enableScopedE2EAuth(page);
  await mockActivationFlow(page);
  await setup?.(page);
  await page.goto(scopedPath(path));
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
