// Layout pins for the kit overlays (board kit.css `.dialog`, `.sheet`,
// `.ov-head`, `.ov-foot`): a floating dialog with a 52px head and a footer bar
// from 1024px up; below 1024px every dialog and right sheet is full-screen
// with a 56px head, a 44px back arrow instead of the X, and the footer pinned
// to the bottom edge.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { fulfillJson } from "./helpers/automation-control-plane-fixtures";

const SERVER = {
  id: "s1",
  name: "Linear",
  enabled: true,
  transport: "http",
  command: null,
  args: [],
  envPlain: {},
  envSecretNames: [],
  url: "https://mcp.linear.app/mcp",
  headerPlain: {},
  headerSecretNames: ["Authorization"],
  extra: {},
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

async function openMcpTab(page: Page) {
  await enableScopedE2EAuth(page);
  await page.route(/\/api\/repos(?:\?.*)?$/, (route) => fulfillJson(route, []));
  await page.route(/\/api\/mcp-servers(?:\/[^/?]+)?(?:\?.*)?$/, (route) =>
    fulfillJson(route, { servers: [SERVER] })
  );
  await page.goto(scopedPath("connections?tab=mcp"));
  await expect(page.getByTestId("mcp-server-s1")).toBeVisible();
}

function background(locator: Locator) {
  return locator.evaluate(
    (element) => getComputedStyle(element).backgroundColor
  );
}

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  if (!value) throw new Error("no box");
  return value;
}

test.describe("overlays from 1024px up", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a dialog floats with a 52px head, a 28px X and a footer bar on its bottom edge", async ({
    page,
  }) => {
    await openMcpTab(page);
    await page
      .getByTestId("mcp-server-s1")
      .getByRole("button", { name: "Edit" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Edit MCP server" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("border-top-left-radius", "12px");

    // Poll past the zoom-in so the frame is measured at rest.
    await expect.poll(async () => (await box(dialog)).width).toBe(720);
    const frame = await box(dialog);
    const title = await box(dialog.locator('[data-slot="dialog-title"]'));
    expect(title.height).toBe(52);
    expect(title.x - frame.x).toBe(20);

    const close = dialog.getByRole("button", { name: "Close" });
    await expect(close).toBeVisible();
    expect((await box(close)).width).toBe(28);
    await expect(dialog.getByRole("button", { name: "Back" })).toBeHidden();

    const footer = dialog.locator('[data-slot="dialog-footer"]');
    await expect(footer).toHaveCSS("border-top-width", "1px");
    expect(await background(footer)).toBe(await background(dialog));
    const foot = await box(footer);
    expect(Math.round(foot.y + foot.height)).toBe(
      Math.round(frame.y + frame.height)
    );
  });

  test("the keyboard shortcuts sheet floats 400px wide, 8px in from the edges", async ({
    page,
  }) => {
    await openMcpTab(page);
    await page.locator("body").click({ position: { x: 5, y: 400 } });
    await page.keyboard.press("ControlOrMeta+/");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveCSS("border-top-left-radius", "12px");
    await expect
      .poll(() => box(sheet))
      .toEqual({ x: 1032, y: 8, width: 400, height: 884 });
    await expect(sheet.getByRole("button", { name: "Back" })).toBeHidden();
    await expect(sheet.locator('[data-slot="shortcut-row"]').first()).toHaveCSS(
      "height",
      "36px"
    );
  });
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
]) {
  test.describe(`overlays at ${viewport.width}px`, () => {
    test.use({ viewport });

    test("a dialog is full-screen with a back arrow and a pinned footer", async ({
      page,
    }) => {
      await openMcpTab(page);
      await page
        .getByTestId("mcp-server-s1")
        .getByRole("button", { name: "Edit" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Edit MCP server" });
      await expect(dialog).toBeVisible();
      await expect.poll(() => box(dialog)).toEqual({ x: 0, y: 0, ...viewport });
      await expect(dialog).toHaveCSS("border-top-left-radius", "0px");

      const back = dialog.getByRole("button", { name: "Back" });
      await expect(back).toBeVisible();
      expect((await box(back)).width).toBe(44);
      await expect(dialog.getByRole("button", { name: "Close" })).toBeHidden();
      const title = dialog.locator('[data-slot="dialog-title"]');
      expect((await box(title)).height).toBe(56);
      await expect(title).toHaveCSS("border-bottom-width", "1px");
      // The sticky bars share the dialog's surface, whatever it is.
      const surface = await background(dialog);
      expect(await background(title)).toBe(surface);
      expect(
        await background(dialog.locator('[data-slot="dialog-footer"]'))
      ).toBe(surface);

      const foot = await box(dialog.locator('[data-slot="dialog-footer"]'));
      expect(Math.round(foot.y + foot.height)).toBe(viewport.height);

      await back.click();
      await expect(dialog).toHaveCount(0);
    });

    test("a confirmation is full-screen with its actions on the bottom edge", async ({
      page,
    }) => {
      await openMcpTab(page);
      await page
        .getByTestId("mcp-server-s1")
        .getByRole("button", { name: "Delete" })
        .click();
      const alert = page.getByRole("alertdialog");
      await expect(alert).toBeVisible();
      await expect.poll(() => box(alert)).toEqual({ x: 0, y: 0, ...viewport });
      const cancel = await box(alert.getByRole("button", { name: "Cancel" }));
      expect(cancel.height).toBe(40);
      const foot = await box(
        alert.locator('[data-slot="alert-dialog-footer"]')
      );
      expect(Math.round(foot.y + foot.height)).toBe(viewport.height);
    });

    test("the keyboard shortcuts sheet is full-screen with a back arrow", async ({
      page,
    }) => {
      await openMcpTab(page);
      await page.locator("body").click({ position: { x: 5, y: 400 } });
      await page.keyboard.press("ControlOrMeta+/");
      const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
      await expect(sheet).toBeVisible();
      await expect.poll(() => box(sheet)).toEqual({ x: 0, y: 0, ...viewport });
      await expect(sheet.getByRole("button", { name: "Back" })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Close" })).toBeHidden();
    });
  });
}
