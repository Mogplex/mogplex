import type { Locator, Page } from "@playwright/test";
import {
  expect,
  fulfillJson,
  mockTeamSettings,
  TEAM,
  TEAM_SETTINGS_PATH,
  test,
} from "./helpers/run-checks-fixtures";

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

const member = (
  userId: string,
  name: string,
  role: string,
  isCurrentUser = false
) => ({
  userId,
  name,
  username: name.toLowerCase(),
  email: `${name.toLowerCase()}@example.com`,
  avatarUrl: null,
  role,
  joinedAt: "2026-10-01T10:00:00Z",
  isCurrentUser,
});

const auditEvent = (
  id: string,
  action: string,
  decisionCode: string | null
) => ({
  id,
  action,
  decisionCode,
  targetType: "member",
  targetId: "user-2",
  actorUserId: "user-1",
  repoId: null,
  sandboxRecordId: null,
  aiCallId: null,
  jobRunId: null,
  requestId: null,
  authSource: "session",
  payload: {},
  createdAt: "2026-12-04T10:00:00Z",
});

test.describe("team Audit on the kit", () => {
  test("desktop: Audit filters by category, member and time, and its table columns line up", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockTeamSettings(page, "owner");
    await page.route(`**/api/teams/${TEAM.id}/members`, (route) =>
      fulfillJson(route, {
        team: TEAM,
        viewer: { role: "owner", canManage: true },
        members: [
          member("user-1", "Alex", "owner", true),
          member("user-2", "Blake", "admin"),
        ],
        invites: [],
      })
    );
    const requests: Array<Record<string, string>> = [];
    // Holds the first Denied page so the test can look at the list while
    // it still shows the previous filter's page.
    let releaseDenied = () => {};
    const deniedHeld = new Promise<void>((resolve) => {
      releaseDenied = resolve;
    });
    await page.route(
      `**/api/teams/${TEAM.id}/audit-events**`,
      async (route) => {
        const params = Object.fromEntries(
          new URL(route.request().url()).searchParams
        );
        requests.push(params);
        if (params.category === "denied" && !params.actor) await deniedHeld;
        return fulfillJson(
          route,
          params.cursor
            ? {
                events: [auditEvent("event-3", "team.key.deleted", null)],
                nextCursor: null,
                viewer: { canManage: true },
              }
            : {
                events: [
                  auditEvent("event-1", "member.role_changed", null),
                  auditEvent(
                    "event-2",
                    "model.denied",
                    "model_not_in_allowlist"
                  ),
                ],
                nextCursor: "next-page",
                viewer: { canManage: true },
                counts: {
                  all: 48,
                  denied: 6,
                  members: 17,
                  keys: 11,
                  github: 14,
                },
              }
        );
      }
    );
    await page.goto(`${TEAM_SETTINGS_PATH}/audit`);

    const table = page.getByRole("table", { name: "Audit events" });
    await expect(table.getByRole("row")).toHaveCount(3);
    // Action in dot notation; a member target shows the person's name.
    await expect(table).toContainText("member.role_changed");
    await expect(table).toContainText("member · Blake");
    await expect(table).toContainText("model not in allowlist");
    // Fixed tracks: every row's Target cell starts where the head's does.
    const targetX = async (row: Locator) =>
      (await row.getByRole("cell").nth(3).boundingBox())!.x;
    const headX = (await table
      .getByRole("columnheader", { name: "Target" })
      .boundingBox())!.x;
    for (const index of [1, 2]) {
      expect(await targetX(table.getByRole("row").nth(index))).toBe(headX);
    }

    const chips = page.getByRole("group", { name: "Event filter" });
    await expect(chips.getByRole("button")).toHaveText([
      "All48",
      "Denied6",
      "Members and invites17",
      "Keys and models11",
      "GitHub14",
    ]);
    expect(requests[0]).toEqual({ since: "7" });

    await page.getByRole("button", { name: "Load older events" }).click();
    await expect(table.getByRole("row")).toHaveCount(4);
    await expect(table).toContainText("team.key.deleted");
    expect(requests.at(-1)).toEqual({ since: "7", cursor: "next-page" });

    await chips.getByRole("button", { name: /^Denied/ }).click();
    await expect(
      chips.getByRole("button", { name: /^Denied/ })
    ).toHaveAttribute("aria-pressed", "true");
    // The old page's cursor belongs to the old filters: no paging until
    // the Denied page arrives.
    await expect
      .poll(() => requests.at(-1))
      .toEqual({ since: "7", category: "denied" });
    await expect(
      page.getByRole("button", { name: "Load older events" })
    ).toHaveCount(0);
    releaseDenied();
    await expect(
      page.getByRole("button", { name: "Load older events" })
    ).toBeVisible();
    await page.getByLabel("Member", { exact: true }).selectOption("user-2");
    await page.getByLabel("Time range").selectOption("");
    await page
      .getByRole("searchbox", { name: "Search actions and targets" })
      .fill("model");
    await expect
      .poll(() => requests.at(-1))
      .toEqual({ q: "model", actor: "user-2", category: "denied" });
  });

  test("phone: Audit keeps search and a Filters sheet on one line, events become cards", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockTeamSettings(page, "owner");
    await page.route(`**/api/teams/${TEAM.id}/members`, (route) =>
      fulfillJson(route, {
        team: TEAM,
        viewer: { role: "owner", canManage: true },
        members: [member("user-1", "Alex", "owner", true)],
        invites: [],
      })
    );
    await page.route(`**/api/teams/${TEAM.id}/audit-events**`, (route) =>
      fulfillJson(route, {
        events: [auditEvent("event-1", "member.role_changed", null)],
        nextCursor: null,
        viewer: { canManage: true },
        counts: { all: 1, denied: 0, members: 1, keys: 0, github: 0 },
      })
    );
    await page.goto(`${TEAM_SETTINGS_PATH}/audit`);

    const search = page.getByRole("searchbox", {
      name: "Search actions and targets",
    });
    const filtersButton = page.getByRole("button", { name: "Filters" });
    const [searchBox, filtersBox] = await Promise.all([
      search.boundingBox(),
      filtersButton.boundingBox(),
    ]);
    expect(
      Math.abs(
        searchBox!.y +
          searchBox!.height / 2 -
          (filtersBox!.y + filtersBox!.height / 2)
      )
    ).toBeLessThan(2);
    await expect(page.getByLabel("Member", { exact: true })).toBeHidden();
    await filtersButton.click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet.getByLabel("Member", { exact: true })).toBeVisible();
    await expect(sheet.getByLabel("Time range")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("table", { name: "Audit events" })
    ).toContainText("member.role_changed");
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});
