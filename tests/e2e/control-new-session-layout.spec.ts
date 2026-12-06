import { expect, test, type Locator } from "@playwright/test";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";

// Computed sizes retry until the rail has settled; a bounding box read
// mid-transition is null or off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

test("new session: 28px project select with its helper, lanes under the options, no Cancel; on a phone project and model share a row above a full-width Start", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockControlWorkspace(page);
  await page
    .getByRole("complementary", { name: "Sessions", exact: true })
    .getByRole("button", { name: "New session" })
    .click();
  const row = page.getByTestId("control-project-row");
  await px(row.getByLabel("Project", { exact: true }), "height", 28);
  // The select leads with the board's 14px repo book.
  await px(
    row
      .getByLabel("Project", { exact: true })
      .locator('[data-palette-icon="repo"]'),
    "width",
    14
  );
  await expect(
    row.getByLabel("Project", { exact: true }).locator("[data-project-mark]")
  ).toHaveCount(0);
  await expect(row.locator(".control-new-helper")).toHaveText(
    /^main · last session /
  );
  const composer = page.getByTestId("control-new-mission-dropzone");
  await expect(
    composer.getByRole("button", { name: "Cancel", exact: true })
  ).toHaveCount(0);
  const parallel = composer.getByRole("group", { name: "Parallel sessions" });
  await expect(parallel.getByTestId("parallel-lane-count")).toHaveText(
    "1 session"
  );
  await parallel
    .getByRole("button", { name: "Add a parallel session" })
    .click();
  await expect(composer.locator(".control-lane-chip").first()).toHaveText(
    /^Lane 1 · /
  );
  const opts = composer.locator(".control-composer-opts");
  const lanes = composer.locator(".control-composer-lanes");
  const [optsBox, lanesBox] = await Promise.all([
    opts.boundingBox(),
    lanes.boundingBox(),
  ]);
  expect(lanesBox!.y).toBeGreaterThan(optsBox!.y);

  await page.setViewportSize({ width: 390, height: 844 });
  const project = row.getByLabel("Project", { exact: true });
  const model = row.locator(".control-new-model .control-chip");
  await expect(model).toBeVisible();
  const [projectBox, modelBox] = await Promise.all([
    project.boundingBox(),
    model.boundingBox(),
  ]);
  expect(Math.abs(projectBox!.y - modelBox!.y)).toBeLessThanOrEqual(1);
  // The chip takes its half of the row; the name ellipsizes inside it.
  expect(modelBox!.width).toBeGreaterThan(150);
  expect(
    await row.evaluate((node) => node.scrollWidth <= node.clientWidth)
  ).toBe(true);
  await expect(opts.locator(".control-opts-model")).toBeHidden();
  const start = composer.getByRole("button", { name: "Start 2 sessions" });
  await px(start, "height", 44);
  expect((await start.boundingBox())!.width).toBeGreaterThan(300);
  const [phoneOpts, phoneLanes] = await Promise.all([
    opts.boundingBox(),
    lanes.boundingBox(),
  ]);
  expect(phoneLanes!.y).toBeLessThan(phoneOpts!.y);
  await expect(page.locator(".control-new .control-hint")).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);

  // New project: project and model keep the first line in halves; the owner
  // and the name share the next line.
  await page.getByRole("combobox", { name: "Project", exact: true }).click();
  await page.getByRole("option", { name: "New project…" }).click();
  const name = page.getByLabel("New project name");
  const owner = row.locator('[data-slot="select-trigger"]');
  await expect(name).toBeVisible();
  await expect(owner).not.toHaveCSS("height", "28px");
  const [newProject, newModel, ownerBox, nameBox] = await Promise.all([
    project.boundingBox(),
    model.boundingBox(),
    owner.boundingBox(),
    name.boundingBox(),
  ]);
  for (const box of [newProject, newModel, ownerBox, nameBox])
    expect(box!.width).toBeGreaterThan(150);
  expect(Math.abs(newProject!.y - newModel!.y)).toBeLessThanOrEqual(1);
  expect(ownerBox!.y).toBeGreaterThan(newModel!.y + newModel!.height);
  expect(Math.abs(ownerBox!.y - nameBox!.y)).toBeLessThanOrEqual(1);
  expect(
    await page
      .locator(".control-new")
      .evaluate((node) => node.scrollWidth <= node.clientWidth)
  ).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
});
