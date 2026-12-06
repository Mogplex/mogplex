import { expect, type Page } from "@playwright/test";

/**
 * Opens the canvas's right-click menu on empty canvas, near the bottom-left
 * corner where no node sits. The event goes to the pane itself, so floating
 * canvas chrome cannot intercept it.
 */
export async function openCanvasMenu(page: Page) {
  const pane = page.locator(".react-flow__pane");
  const bounds = await pane.boundingBox();
  if (!bounds) throw new Error("The canvas pane is not on screen.");
  await pane.dispatchEvent("contextmenu", {
    clientX: bounds.x + 40,
    clientY: bounds.y + bounds.height - 40,
    button: 2,
    bubbles: true,
    cancelable: true,
  });
  const menu = page.getByTestId("flow-context-menu");
  await expect(menu).toBeVisible();
  return menu;
}
