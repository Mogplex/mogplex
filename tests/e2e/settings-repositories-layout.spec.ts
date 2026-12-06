// Layout pins for Settings → Repositories on the settings template: one-line
// repository rows with a branch column and neutral actions, owner cards that
// fold after five rows, and the phone head (no squeezed actions, a full-width
// Sync GitHub under the toolbar).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  connected,
  dashboard,
  repoLink,
} from "./helpers/repository-settings-fixtures";

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) throw new Error("no box");
  return result;
}

const color = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).color);

/** Gives every connected repository a default branch and acme ten more rows. */
async function populated(page: Page) {
  const { repos } = await dashboard(page);
  for (const repo of repos) Object.assign(repo, { default_branch: "main" });
  for (let index = 1; index <= 10; index += 1) {
    repos.push({
      ...repos.find((repo) => repo.id === "acme-app")!,
      id: `acme-${index}`,
      name: `service-${index}`,
      full_name: `acme/service-${index}`,
    });
  }
  await page.reload();
  await expect(repoLink(page, "acme/app")).toBeVisible();
}

test.describe("Repositories on desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("rows are one line with the default branch and neutral actions", async ({
    page,
  }) => {
    await populated(page);
    const alex = connected(page).getByRole("region", {
      name: "alex",
      exact: true,
    });
    const row = alex.getByRole("listitem").filter({
      has: page.getByRole("link", { name: "Open alex/alpha on GitHub" }),
    });
    expect((await box(row)).height).toBe(44);
    await expect(row.getByTitle("Default branch")).toHaveText("main");
    const remove = row.getByRole("button", { name: "Remove alex/alpha" });
    const settings = row.getByRole("button", {
      name: "Settings for alex/alpha",
    });
    expect(await color(remove)).toBe(await color(settings));

    // Owner header: a one-letter tile, never a remote avatar.
    await expect(alex.locator("img")).toHaveCount(0);
    await expect(alex.locator(".set-repos-tile")).toHaveAttribute(
      "data-initial",
      "A"
    );

    const search = page.getByRole("searchbox", { name: "Search repositories" });
    expect((await box(search.locator(".."))).width).toBe(256);
    await expect(
      page.getByRole("button", { name: "Show removed (1)" })
    ).toBeVisible();
  });

  test("an owner card shows five rows and folds the rest", async ({ page }) => {
    await populated(page);
    const acme = connected(page).getByRole("list", {
      name: "acme repositories",
    });
    const repoRows = acme.getByRole("link", { name: /^Open acme\// });
    await expect(repoRows).toHaveCount(5);
    const more = acme.getByRole("button", { name: "Show 6 more" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.click();
    await expect(repoRows).toHaveCount(11);
    await expect(
      acme.getByRole("button", { name: "Show fewer" })
    ).toBeVisible();

    // A search shows every match without the fold.
    await page.getByRole("button", { name: "Show fewer" }).click();
    await page
      .getByRole("searchbox", { name: "Search repositories" })
      .fill("service");
    await expect(repoRows).toHaveCount(10);
    await expect(acme.getByRole("button", { name: /^Show / })).toHaveCount(0);
  });

  test("the removed toggle reads Show removed when the owner filter leaves nothing removed", async ({
    page,
  }) => {
    await dashboard(page);
    await page.getByRole("button", { name: "Show removed (1)" }).click();
    await expect(
      page.getByRole("button", { name: "Hide removed" })
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Owner", { exact: true }).selectOption("team");
    const toggle = page.getByRole("button", { name: "Show removed (0)" });
    await expect(toggle).toBeDisabled();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    // The choice returns with an owner that has removed repositories.
    await page.getByLabel("Owner", { exact: true }).selectOption("alex");
    await expect(
      page.getByRole("button", { name: "Hide removed" })
    ).toBeVisible();
  });

  test("the not-connected card leads with its count and a neutral Remove all", async ({
    page,
  }) => {
    await dashboard(page);
    const notice = page.getByRole("region", {
      name: "Not connected repositories",
    });
    const removeAll = notice.getByRole("button", {
      name: "Remove all not-connected repositories",
    });
    await expect(removeAll).toBeVisible();
    // Neutral secondary, not destructive: the same colour as the page's
    // other secondary button (the phone Sync GitHub, hidden at this width),
    // and not the danger colour.
    const [secondary, danger] = await page.evaluate(() => {
      const phoneSync = [...document.querySelectorAll("button")].find(
        (button) =>
          button.textContent?.includes("Sync GitHub") &&
          button.className.includes("lg:hidden")
      );
      const probe = document.createElement("span");
      probe.style.color = "var(--bad)";
      document.body.append(probe);
      const bad = getComputedStyle(probe).color;
      probe.remove();
      return [phoneSync ? getComputedStyle(phoneSync).color : "", bad];
    });
    expect(secondary).not.toBe("");
    expect(await color(removeAll)).toBe(secondary);
    expect(await color(removeAll)).not.toBe(danger);
    await expect(
      notice.getByRole("listitem").filter({ hasText: "skhard99/docs" })
    ).toHaveText("skhard99/docs · GitHub App not installed for this owner");
  });
});

test.describe("Repositories on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the head keeps its sentence, the toolbar stacks and Sync GitHub fills its line", async ({
    page,
  }) => {
    await populated(page);
    const sub = page.locator(".app-page-sub");
    await expect(sub).toContainText("grouped by GitHub owner");
    expect((await box(sub)).width).toBe(390 - 32);
    await expect(
      page.getByRole("link", { name: "Manage sandboxes" })
    ).toBeHidden();

    const search = page.getByRole("searchbox", { name: "Search repositories" });
    expect((await box(search.locator(".."))).width).toBe(390 - 32);
    const sync = page.getByRole("button", { name: "Sync GitHub" });
    const syncBox = await box(sync);
    expect(syncBox.height).toBe(40);
    expect(syncBox.width).toBe(390 - 32);
    expect((await box(search)).y).toBeLessThan(syncBox.y);

    // Owner access is an icon button on the header line.
    const manage = page.getByRole("link", {
      name: "Manage acme repository access on GitHub",
    });
    expect((await box(manage)).width).toBeLessThanOrEqual(28);

    // Rows stay one line.
    const row = connected(page)
      .getByRole("listitem")
      .filter({
        has: page.getByRole("link", { name: "Open alex/alpha on GitHub" }),
      });
    expect((await box(row)).height).toBeLessThanOrEqual(48);

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // Picking an owner adds "Remove all from <owner>" to the line; the
    // select keeps room for the owner's name and its chevron.
    const ownerSelect = page.getByLabel("Owner", { exact: true });
    await ownerSelect.selectOption("acme");
    await expect(
      page.getByRole("button", { name: "Remove all from acme" })
    ).toBeVisible();
    const fits = await ownerSelect.evaluate((el) => {
      const select = el as HTMLSelectElement;
      const style = getComputedStyle(select);
      const context = document.createElement("canvas").getContext("2d")!;
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const text = context.measureText(select.selectedOptions[0].text).width;
      const padding =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return select.clientWidth >= Math.ceil(text + padding);
    });
    expect(fits).toBe(true);
  });
});
