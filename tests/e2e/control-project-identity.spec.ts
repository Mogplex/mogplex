import { expect, test, type Locator, type Page } from "@playwright/test";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";
import { fulfillJson } from "./helpers/automation-control-plane-fixtures";
import { scopedPath } from "./helpers/auth";

const ICON_URL = "https://icons.example.test/widgets.png";
// 1x1 opaque PNG, so the sidebar icon has real pixels to load.
const PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

type RepoPatch = Record<string, unknown> & { id: string };

async function mockProject(page: Page, initial: Record<string, unknown> = {}) {
  const patches: RepoPatch[] = [];
  const faviconPosts: string[] = [];
  let repo: Record<string, unknown> = {
    id: "repo-widgets",
    full_name: "acme/widgets",
    owner: "acme",
    name: "widgets",
    default_branch: "main",
    is_hidden: false,
    sandbox_env_vars: {},
    accent_color: null,
    icon_url: null,
    icon_cleared: false,
    ...initial,
  };
  await mockControlWorkspace(page);
  await page.route("**/api/repos**", (route) => {
    if (route.request().method() !== "PATCH") return fulfillJson(route, [repo]);
    const body = route.request().postDataJSON() as RepoPatch;
    patches.push(body);
    repo = { ...repo, ...body };
    return fulfillJson(route, repo);
  });
  // Registered after the collection route so it wins for this path. POST
  // stores the default icon the way the route does: only when none is set.
  await page.route("**/api/repos/repo-widgets/favicon", (route) => {
    if (route.request().method() !== "POST")
      return fulfillJson(route, { url: ICON_URL, source: "homepage" });
    faviconPosts.push(route.request().url());
    if (!repo.icon_url && !repo.icon_cleared)
      repo = { ...repo, icon_url: ICON_URL };
    return fulfillJson(route, {
      icon_url: repo.icon_url,
      icon_cleared: repo.icon_cleared,
    });
  });
  await page.route(ICON_URL, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PIXEL_PNG })
  );
  return { patches, faviconPosts };
}

async function openGeneralTab(page: Page, navigate = true) {
  if (navigate) await page.goto(scopedPath("control?mission=task-one"));
  await page
    .getByRole("button", { name: "Actions for acme/widgets", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Project settings", exact: true })
    .click();
  const drawer = page.getByRole("dialog", { name: "Project settings" });
  await expect(drawer.getByRole("tab", { name: "General" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  return drawer;
}

/**
 * Control's chrome shows the board's repo book; the project's colour and
 * icon show on its row in the new-session project picker. Opens the picker
 * (from the rail's New session when the composer is not up) and returns
 * that row's mark.
 */
async function pickerMark(page: Page): Promise<Locator> {
  const picker = page.getByRole("combobox", { name: "Project", exact: true });
  if (!(await picker.isVisible()))
    await page
      .getByRole("complementary", { name: "Sessions", exact: true })
      .getByRole("button", { name: "New session" })
      .click();
  await picker.click();
  return page
    .getByRole("listbox", { name: "Project options" })
    .getByRole("option", { name: /acme\/widgets/ })
    .locator("[data-project-mark]");
}

async function closePicker(page: Page) {
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("listbox", { name: "Project options" })
  ).toBeHidden();
}

/** The colour a theme token resolves to on this page, as computed CSS. */
async function resolvedColor(page: Page, token: string) {
  return page.evaluate((value) => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = value;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, token);
}

async function expectLoadedIcon(mark: Locator) {
  await expect(mark).toHaveJSProperty("tagName", "IMG");
  await expect(mark).toHaveAttribute("src", ICON_URL);
  await expect
    .poll(() => mark.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
}

test("the rail and session head show the repo book; the picker row wears the favicon without anyone pressing the button", async ({
  page,
}) => {
  const { faviconPosts, patches } = await mockProject(page);
  await page.goto(scopedPath("control?mission=task-one"));

  // The board's book, not the project mark, in the rail and the head.
  const rail = page.getByRole("complementary", { name: "Sessions" });
  const header = page.locator("header.control-task-header");
  await expect(
    rail
      .locator("button[aria-expanded]", { hasText: "acme/widgets" })
      .locator('[data-palette-icon="repo"]')
  ).toBeVisible();
  await expect(header.locator('[data-palette-icon="repo"]')).toBeVisible();
  await expect(rail.locator("[data-project-mark]")).toHaveCount(0);
  await expect(header.locator("[data-project-mark]")).toHaveCount(0);

  await expectLoadedIcon(await pickerMark(page));
  // One lookup, and the server stored it.
  expect(faviconPosts).toHaveLength(1);
  expect(patches).toEqual([]);

  // Stored once: a later visit renders the saved icon without looking again.
  await page.reload();
  await expectLoadedIcon(await pickerMark(page));
  expect(faviconPosts).toHaveLength(1);
});

test("a saved colour and favicon show in the project picker, and a cleared icon never resolves again", async ({
  page,
}) => {
  const { patches, faviconPosts } = await mockProject(page, {
    icon_cleared: true,
  });
  const drawer = await openGeneralTab(page);

  const colours = drawer.getByRole("radiogroup", { name: "Project colour" });
  await expect(colours.getByRole("radio", { name: "Auto" })).toBeChecked();
  await colours.getByRole("radio", { name: "Teal" }).click();
  await drawer.getByRole("button", { name: "Use favicon" }).click();
  await expect(drawer.getByLabel("Icon URL")).toHaveValue(ICON_URL);
  await drawer.getByRole("button", { name: "Save Settings" }).click();

  await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
  expect(patches.at(-1)).toMatchObject({
    accent_color: "teal",
    icon_url: ICON_URL,
    icon_cleared: false,
  });
  await drawer.getByRole("button", { name: "Close" }).click();

  const mark = await pickerMark(page);
  await expectLoadedIcon(mark);
  const teal = await resolvedColor(page, "var(--project-teal)");
  await expect(mark).toHaveCSS("outline-color", teal);
  await closePicker(page);

  // Clearing the icon falls back to a dot in the chosen colour, for good.
  await openGeneralTab(page, false);
  await drawer.getByRole("button", { name: "Clear" }).click();
  await drawer.getByRole("button", { name: "Save Settings" }).click();
  await expect(page.getByText("Settings saved").first()).toBeVisible();
  expect(patches.at(-1)).toMatchObject({ icon_url: null, icon_cleared: true });
  // Only what the operator changed is sent: the colour stays as saved.
  expect(patches.at(-1)).not.toHaveProperty("accent_color");

  // Other saves never carry colour or icon, so a stale cache cannot undo a
  // clear or write back an old colour.
  await drawer.getByRole("tab", { name: "Environment variables" }).click();
  await drawer.getByRole("button", { name: "Save variables" }).click();
  await expect.poll(() => patches.length).toBe(3);
  for (const key of ["accent_color", "icon_url", "icon_cleared"])
    expect(patches.at(-1)).not.toHaveProperty(key);

  await drawer.getByRole("button", { name: "Close" }).click();
  const dot = await pickerMark(page);
  await expect(dot).toHaveJSProperty("tagName", "SPAN");
  await expect(dot).toHaveCSS("background-color", teal);

  await page.reload();
  const reloaded = await pickerMark(page);
  await expect(reloaded).toHaveJSProperty("tagName", "SPAN");
  await expect(reloaded).toHaveCSS("background-color", teal);
  expect(faviconPosts).toEqual([]);
});

for (const width of [420, 560]) {
  test(`at a ${width}px drawer the tab list stays on one row above the General form`, async ({
    page,
  }) => {
    await page.addInitScript((size) => {
      window.localStorage.setItem("mogplex.sheet.size.right", String(size));
    }, width);
    await mockProject(page);
    const drawer = await openGeneralTab(page);
    await expect
      .poll(async () => (await drawer.boundingBox())?.width)
      .toBe(width);

    const tabList = drawer.getByRole("tablist");
    const listBox = await tabList.boundingBox();
    const firstField = drawer.getByRole("radiogroup", {
      name: "Project colour",
    });
    const fieldBox = await firstField.boundingBox();
    if (!listBox || !fieldBox) throw new Error("Drawer layout did not render");
    // One row: no wrapped rows hanging below the list into the form.
    expect(listBox.height).toBeLessThanOrEqual(40);
    expect(fieldBox.y).toBeGreaterThanOrEqual(listBox.y + listBox.height);
    // Every tab trigger sits inside the list's own row.
    for (const tab of await tabList.getByRole("tab").all()) {
      const box = await tab.boundingBox();
      expect(box?.y).toBeGreaterThanOrEqual(listBox.y);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
        listBox.y + listBox.height
      );
    }

    // Tabs past the edge scroll into reach rather than wrapping.
    await drawer.getByRole("tab", { name: "Snapshot" }).click();
    await expect(
      drawer.getByRole("tab", { name: "Snapshot" })
    ).toBeInViewport();
    await expect(drawer.getByRole("tab", { name: "Snapshot" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
}
