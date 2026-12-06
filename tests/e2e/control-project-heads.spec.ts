import { expect, test } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
} from "./helpers/automation-control-plane-fixtures";

test("every project head in the rail wears the board's repo book, under either sort and in both themes", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  const projects = [
    "acme/alpha",
    "acme/beta",
    "acme/gamma",
    "Mogplex/mogplex",
    "mogplex",
    null,
  ];
  // These are saved repository bindings; name-only sessions are Unlinked.
  await page.route("**/api/repos**", (route) => fulfillJson(route, []));
  await page.route("**/api/control/sessions**", (route) =>
    fulfillJson(
      route,
      projects.map((project, i) => ({
        id: `session-${i}`,
        title: `Conversation ${i}`,
        project,
        repo_id: project ? `repo-${i}` : null,
        pinned: false,
        updated_at: new Date(2026, 8, 5, 12 - i).toISOString(),
      }))
    )
  );
  await page.goto(scopedPath("control"));
  const sidebar = page.getByRole("complementary", { name: "Sessions" });
  const names = projects.map((project) => project ?? "Unlinked");
  // The board draws the same book on every project head, Unlinked included;
  // a project's colour and icon live in the project picker instead.
  const books = async () => {
    for (const name of names) {
      const head = sidebar.getByRole("button", {
        name: `${name} 1`,
        exact: true,
      });
      await expect(head.locator('[data-palette-icon="repo"]')).toHaveCSS(
        "width",
        "14px"
      );
      await expect(head.locator("[data-project-mark]")).toHaveCount(0);
    }
  };
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await books();
  await sidebar.getByRole("button", { name: "Sidebar options" }).click();
  await page.getByRole("menuitem", { name: "Sort sessions by" }).hover();
  await page.getByRole("menuitemradio", { name: "Name", exact: true }).click();
  await books();
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await books();

  // The phone sessions sheet shares the rail's project heads.
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Open sessions", exact: true })
    .click();
  const sheet = page.getByRole("dialog").filter({ hasText: "acme/alpha" });
  await expect(
    sheet
      .getByRole("button", { name: "acme/alpha 1", exact: true })
      .locator('[data-palette-icon="repo"]')
  ).toHaveCSS("width", "14px");
  await expect(sheet.locator("[data-project-mark]")).toHaveCount(0);
});
