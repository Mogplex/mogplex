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

  await expect(rail.getByRole("button", { name: "Search" })).toBeVisible();
  // The sheet trigger belongs to the phone bar only.
  await expect(
    page.getByRole("button", { name: "Open sessions", exact: true })
  ).toBeHidden();
  const filter = rail.getByRole("button", { name: "All", exact: true });
  await px(filter, "height", 24);
  const project = rail.locator("nav button[aria-expanded]").first();
  await px(project, "height", 28);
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
  await expect(head.getByRole("button", { name: "Add action" })).toContainText(
    "Add action"
  );

  // The follow-up composer is flush with the conversation column.
  const column = page.locator(".control-task-column");
  const composer = page.getByTestId("control-composer-dropzone");
  await expect
    .poll(async () => {
      const [c, m] = await Promise.all([
        column.boundingBox(),
        composer.boundingBox(),
      ]);
      return c && m ? [m.x - c.x, c.width - m.width] : null;
    })
    .toEqual([0, 0]);
  await expect(composer).toHaveCSS("border-radius", "0px");

  const planTab = page.getByRole("button", { name: "Open plan", exact: true });
  await px(planTab, "height", 28);
  await planTab.click();
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await expect(panel).toContainText("Update welcome copy");
  await px(panel, "width", 420);
  await expect(
    page.getByRole("separator", { name: "Resize task tools" })
  ).toBeVisible();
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

test("phone Command Center: one 44px bar, sessions in a 320px sheet, tool tabs in one scrolling row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockControlWorkspace(page);
  await expect(
    page.getByRole("complementary", { name: "Sessions", exact: true })
  ).toBeHidden();
  const head = page.getByRole("banner");
  await px(head, "height", 44);
  await expect(head).toContainText("Refresh welcome page");
  // Menu triggers keep their names but drop their labels.
  const addAction = head.getByRole("button", { name: "Add action" });
  await expect(addAction).toBeVisible();
  await px(addAction, "width", 32);

  for (const tool of ["preview", "changes"]) {
    await expect(
      page.getByRole("button", { name: `Open ${tool}`, exact: true })
    ).toBeInViewport({ ratio: 1 });
  }
  // The row scrolls sideways instead of wrapping: the last tabs sit past the
  // edge until the row is scrolled, and the page itself never widens.
  for (const tool of ["plan", "terminal"]) {
    const tab = page.getByRole("button", { name: `Open ${tool}`, exact: true });
    await tab.scrollIntoViewIfNeeded();
    await expect(tab).toBeInViewport({ ratio: 0.99 });
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);

  await head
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
  await expect(head).toContainText("Review billing flow");
});

test("320px Command Center: the sessions sheet clamps to the viewport minus the 48px edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockControlWorkspace(page);
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Open sessions", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Sessions", exact: true });
  await expect(sheet).toBeVisible();
  await px(sheet, "width", 272);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});
