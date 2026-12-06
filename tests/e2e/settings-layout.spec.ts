import type { Locator, Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import { capacitySummary } from "./helpers/billing";
import {
  expect,
  fulfillJson,
  mockTeamSettings,
  TEAM,
  TEAM_SETTINGS_PATH,
  test,
} from "./helpers/run-checks-fixtures";

// Computed sizes retry until layout settles; a bounding box read
// mid-transition is off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

// A row is 44px with one line of text and grows by its description.
const row44 = async (locator: Locator) => {
  await expect(locator).toHaveCSS("min-height", "44px");
  const box = await locator.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeLessThanOrEqual(60);
};

const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

const headings = (page: Page) => page.locator(".app-page h2").allTextContents();

const apiKey = {
  id: "key-1",
  name: "Laptop CLI",
  prefix: "mog_e2e",
  scopes: ["runs:write"],
  access: "full",
  createdAt: "2026-11-01T10:00:00Z",
  lastUsedAt: "2026-12-04T10:00:00Z",
  expiresAt: null,
};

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

test.describe("personal Settings on the kit", () => {
  test("desktop: an 880px column of sections with 13px headings and 44px rows", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enableScopedE2EAuth(page);
    await page.goto(scopedPath("settings/account"));

    await expect(
      page.getByRole("heading", { level: 1, name: "Account" })
    ).toBeVisible();
    // 880px of content inside the 24px gutters.
    await px(page.locator(".app-page--narrow"), "width", 928);
    expect(await headings(page)).toEqual([
      "Profile",
      "Run checks",
      "GitHub",
      "Session",
    ]);
    await expect(page.locator(".app-set-sec-title").first()).toHaveCSS(
      "font-size",
      "13px"
    );
    const profile = page.locator(".app-set-row").first();
    await row44(profile);
    await expect(profile).toContainText("Alex");
    const runChecks = page.locator(".app-set-row", {
      has: page.getByRole("switch", { name: "Run checks" }),
    });
    await row44(runChecks);
    await expect(page.locator(".app-set-dl > dt")).toHaveText([
      "What it does",
      "What is sent",
      "When it is off",
    ]);
    await px(page.getByRole("button", { name: "Sign out" }), "height", 28);
  });

  test("desktop: Mogplex keys reveal the new secret at the top of the card", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enableScopedE2EAuth(page);
    await page.route("**/api/settings/api-keys", (route) =>
      route.request().method() === "POST"
        ? fulfillJson(route, {
            id: "key-2",
            token: "mog_e2e_layout_token",
            prefix: "mog_e2e",
            scopes: [],
            expiresAt: null,
          })
        : fulfillJson(route, { keys: [apiKey] })
    );
    await page.goto(scopedPath("settings/mogplex-keys"));

    const row = page.locator("[data-key-id='key-1']");
    await row44(row);
    await expect(row).toContainText("Full access");
    await expect(row).toContainText("mog_e2e · runs:write · Created");
    expect(await headings(page)).toEqual(["Keys", "Access"]);

    await page.getByRole("button", { name: "Generate new key" }).click();
    await page.getByLabel("Key name").fill("Work machine");
    await page.getByRole("button", { name: "Generate key" }).click();
    const reveal = page.getByTestId("mogplex-key-reveal");
    await expect(reveal).toContainText("Key created: Work machine");
    await expect(reveal).toContainText("mog_e2e_layout_token");
    await px(
      reveal.getByRole("button", { name: "Copy to clipboard" }),
      "height",
      28
    );
    // The reveal sits above the key rows inside the same card.
    const [revealBox, rowBox] = await Promise.all([
      reveal.boundingBox(),
      row.boundingBox(),
    ]);
    expect(revealBox!.y).toBeLessThan(rowBox!.y);
    await reveal.getByRole("button", { name: "Done" }).click();
    await expect(reveal).toHaveCount(0);
  });

  test("desktop: Billing is one page with four tiles, seven presets and grouped add-ons", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enableScopedE2EAuth(page);
    await page.route("**/api/billing/capacity", (route) =>
      fulfillJson(route, capacitySummary({ concurrencyPurchasesEnabled: true }))
    );
    await page.goto(scopedPath("settings/billing"));

    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Recent usage costs" })
    ).toBeVisible();
    expect((await headings(page)).slice(0, 5)).toEqual([
      "Plus",
      "Add inference credit",
      "Capacity add-ons",
      "Recent usage costs",
      "Payment method",
    ]);
    expect(await gridColumns(page.locator(".app-stat-tiles"))).toBe(4);
    await expect(page.locator(".app-stat-tiles")).toContainText(
      "35 parallel agent runs"
    );
    expect(await gridColumns(page.locator(".app-set-presets"))).toBe(7);
    await px(page.locator(".app-set-group").first(), "height", 36);
    await px(
      page.getByRole("button", { name: "Manage Parallel agent runs +10" }),
      "height",
      28
    );
  });

  test("phone: the column fills the screen, stacked controls fill their line at 40px, presets go two-up", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enableScopedE2EAuth(page);
    await page.route("**/api/settings/keys", (route) =>
      fulfillJson(route, { keys: [] })
    );
    await page.goto(scopedPath("settings/keys"));

    await expect(page.locator(".app-chrome-title")).toHaveText("Provider Keys");
    const addKey = page.getByRole("button", { name: "Add key" }).first();
    await px(addKey, "height", 40);
    const row = page.locator(".app-set-row").first();
    const [rowBox, buttonBox] = await Promise.all([
      row.boundingBox(),
      addKey.boundingBox(),
    ]);
    // The button sits on its own line under the label and spans the row.
    expect(buttonBox!.width).toBeGreaterThan(rowBox!.width - 40);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    await page.goto(scopedPath("settings/billing"));
    expect(await gridColumns(page.locator(".app-stat-tiles"))).toBe(2);
    expect(await gridColumns(page.locator(".app-set-presets"))).toBe(2);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});

test.describe("team Settings on the kit", () => {
  test("desktop: Members has the icon, member and invite rows and the join settings in order", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockTeamSettings(page, "owner");
    await page.route(`**/api/teams/${TEAM.id}/members`, (route) =>
      fulfillJson(route, {
        team: { ...TEAM, iconUrl: "/icon.png" },
        viewer: { role: "owner", canManage: true },
        members: [
          member("user-1", "Alex", "owner", true),
          member("user-2", "Blake", "admin"),
        ],
        invites: [
          {
            id: "invite-1",
            email: "casey@example.com",
            role: "developer",
            expiresAt: "2026-12-20T10:00:00Z",
            createdAt: "2026-12-04T10:00:00Z",
          },
        ],
      })
    );
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);

    const blake = page.locator(".app-set-row", { hasText: "Blake" });
    await row44(blake);
    // The team icon is a row of its own card, not a headed section.
    await expect(
      page.locator(".app-set-row", { hasText: "Team icon" })
    ).toContainText("PNG, JPG, WEBP, or GIF");

    await expect(page.locator(".app-page-sub")).toHaveText(
      `${TEAM.name} · Team roles control model, tool, and sandbox permissions.`
    );
    expect(await headings(page)).toEqual([
      "Members",
      "Pending invites",
      "Ownership",
      "Let teammates join",
    ]);
    await px(
      blake.getByRole("combobox", { name: "Role for Blake" }),
      "height",
      28
    );
    await expect(
      page.locator(".app-set-row", { hasText: "Alex" })
    ).toContainText("you");
    // The invite form is the first row of Pending invites, and an invite
    // row leads with the send glyph, not a status dot.
    const invites = page.locator(".app-set-sec", {
      has: page.getByRole("heading", { name: "Pending invites" }),
    });
    await px(invites.getByLabel("Invite by email"), "height", 32);
    await expect(
      invites
        .locator(".app-set-row", { hasText: "casey@example.com" })
        .locator(".set-members-send")
    ).toBeVisible();
    // "you" is plain text after the name, not a chip.
    await expect(page.locator(".set-members-you")).toHaveText("you");
    await expect(blake.getByRole("button", { name: "Remove" })).toBeVisible();
    await expect(page.getByText("casey@example.com")).toBeVisible();
    await expect(
      page.getByRole("switch", { name: /Allow people from/ })
    ).toBeVisible();
  });

  test("desktop: the team icon tile shows the team's first letter until an icon is uploaded", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockTeamSettings(page, "owner");
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);
    await expect(
      page
        .locator(".app-set-row", { hasText: "Team icon" })
        .locator(".app-set-av")
    ).toHaveText("A");
  });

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

  test("phone: a member row keeps one line with its role and a more menu, the team icon keeps its buttons at the end", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockTeamSettings(page, "owner");
    await page.route(`**/api/teams/${TEAM.id}/members`, (route) =>
      fulfillJson(route, {
        team: { ...TEAM, iconUrl: "/icon.png" },
        viewer: { role: "owner", canManage: true },
        members: [
          member("user-1", "Alex", "owner", true),
          member("user-2", "Blake", "admin"),
        ],
        invites: [],
      })
    );
    await page.goto(`${TEAM_SETTINGS_PATH}/members`);

    await expect(page.locator(".app-chrome-title")).toHaveText("Members");
    const within = async (inner: Locator, outer: Locator) => {
      const [a, b] = await Promise.all([
        inner.boundingBox(),
        outer.boundingBox(),
      ]);
      expect(a!.y).toBeGreaterThanOrEqual(b!.y);
      expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y + b!.height);
      expect(a!.x).toBeGreaterThan(b!.x + b!.width / 2);
    };

    const icon = page.locator(".app-set-row", { hasText: "Team icon" });
    const replace = icon.getByRole("button", { name: "Replace", exact: true });
    await px(replace, "height", 28);
    await within(replace, icon);

    const blake = page.locator(".app-set-row", { hasText: "Blake" });
    const role = blake.getByRole("combobox", { name: "Role for Blake" });
    const more = blake.getByRole("button", { name: "More for Blake" });
    await within(role, blake);
    await within(more, blake);
    await expect(blake.getByRole("button", { name: "Remove" })).toBeHidden();
    // The menu item is the phone's only remove path: it asks, then sends
    // the DELETE for this member.
    let removed = "";
    await page.route(`**/api/teams/${TEAM.id}/members/*`, (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      removed = new URL(route.request().url()).pathname;
      return fulfillJson(route, { ok: true });
    });
    await more.click();
    await page.getByRole("menuitem", { name: "Remove from team" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove member" })
      .click();
    await expect
      .poll(() => removed)
      .toBe(`/api/teams/${TEAM.id}/members/user-2`);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});
