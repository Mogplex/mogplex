import { expect, test, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockSettingsShell,
} from "./helpers/billing-settings-fixtures";
import { mockSettingsPageData, model } from "./helpers/theme-settings-fixtures";

/** Three fresh models on GET; every POST body is recorded. */
async function mockNewArrivals(page: Page) {
  const posted: unknown[] = [];
  await page.route("**/api/models/new-arrivals", async (route) => {
    if (route.request().method() === "POST") {
      posted.push(route.request().postDataJSON());
      return fulfillJson(route, { ok: true });
    }
    return fulfillJson(route, {
      autoEnable: true,
      models: [
        {
          id: "anthropic/claude-opus-5-5",
          name: "Claude Opus 5.5",
          provider: "anthropic",
        },
        { id: "openai/gpt-6", name: "GPT-6", provider: "openai" },
        { id: "google/gemini-4-pro", name: "Gemini 4 Pro", provider: "google" },
      ],
    });
  });
  return posted;
}

test("new models dialog opens with nothing focused and Don't show again hides it", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockSettingsShell(page);
  const posted = await mockNewArrivals(page);

  await page.goto(scopedPath("settings?tab=billing"));

  const dialog = page.getByRole("dialog", {
    name: "3 new models are ready to use",
  });
  await expect(dialog).toBeVisible();
  // Focus sits on the dialog itself, so no button paints a ring on open.
  await expect(dialog).toBeFocused();
  await expect(page.locator("button:focus")).toHaveCount(0);

  // Keyboard users still reach the controls, with the normal ring: the
  // Configuration link in the description comes first, then the buttons.
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("link", { name: "Models → Configuration" })
  ).toBeFocused();
  await expect(page.locator(":focus-visible")).toHaveCount(1);
  const hide = dialog.getByRole("button", { name: "Don't show again" });

  await hide.click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => posted).toEqual([{ action: "hide" }]);
});

test("Settings → Models can turn the new models announcement back on", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockSettingsPageData(page);
  await page.route("**/api/models", (route) =>
    route.fulfill({ json: { models: [model], catalog: [model] } })
  );
  await page.route("**/api/settings/model-chain", (route) =>
    route.fulfill({ json: { primary: model.id, fallbacks: [] } })
  );
  const patched: unknown[] = [];
  await page.route("**/api/models/new-arrivals", async (route) => {
    if (route.request().method() === "PATCH") {
      patched.push(route.request().postDataJSON());
      return fulfillJson(route, { ok: true });
    }
    return fulfillJson(route, {
      models: [],
      autoEnable: true,
      announce: false,
    });
  });

  await page.goto(scopedPath("/models/configuration"));

  const announce = page.getByRole("switch", { name: /Announce new models/ });
  await expect(announce).not.toBeChecked();
  await announce.click();
  await expect(announce).toBeChecked();
  await expect.poll(() => patched).toEqual([{ announce: true }]);
  await expect(
    page.getByRole("switch", { name: /Automatically enable new models/ })
  ).toBeChecked();
});
