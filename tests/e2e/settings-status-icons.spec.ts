// Settings marks are the kit's 14px status glyphs (board row W5-TPL-14):
// a cross for denied audit events, "!" on the not-connected card. Tones the
// board has no glyph for keep the 8px dot.
import { dashboard } from "./helpers/repository-settings-fixtures";
import {
  expect,
  fulfillJson,
  mockTeamSettings,
  TEAM,
  TEAM_SETTINGS_PATH,
  test,
} from "./helpers/run-checks-fixtures";

test.use({ viewport: { width: 1440, height: 900 } });

test("a denied audit event carries the 14px cross glyph", async ({ page }) => {
  await mockTeamSettings(page, "owner");
  await page.route(`**/api/teams/${TEAM.id}/audit-events**`, (route) =>
    fulfillJson(route, {
      events: [
        {
          id: "event-1",
          action: "model.denied",
          decisionCode: "model_not_in_allowlist",
          targetType: "model",
          targetId: "gpt-x",
          actorUserId: null,
          repoId: null,
          sandboxRecordId: null,
          aiCallId: null,
          jobRunId: null,
          requestId: null,
          authSource: "session",
          payload: {},
          createdAt: "2026-12-04T10:00:00Z",
        },
      ],
      nextCursor: null,
      viewer: { canManage: true },
      counts: { all: 1, denied: 1, members: 0, keys: 0, github: 0 },
    })
  );
  await page.goto(`${TEAM_SETTINGS_PATH}/audit`);
  const denied = page
    .getByRole("table", { name: "Audit events" })
    .getByRole("img", { name: "Denied" });
  await expect(denied).toHaveAttribute("data-state", "fail");
  await expect(denied).toHaveCSS("width", "14px");
});

test("the not-connected card leads with the warn glyph", async ({ page }) => {
  await dashboard(page);
  const notice = page.getByRole("region", {
    name: "Not connected repositories",
  });
  const glyph = notice.locator('svg[data-state="warn"]');
  await expect(glyph).toBeVisible();
  await expect(glyph).toHaveCSS("width", "14px");
  await expect(notice.locator(".app-dot")).toHaveCount(0);
});
