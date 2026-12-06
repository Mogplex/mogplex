import { expect, test, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
} from "./helpers/automation-control-plane-fixtures";
import { mockControlWorkspace } from "./helpers/control-workspace-fixture";

async function openRoster(page: Page) {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await page.route("**/api/repos**", (route) => fulfillJson(route, []));
  await page.route("**/api/agents**", (route) => fulfillJson(route, []));
  await page.route("**/api/control/sessions**", (route) =>
    fulfillJson(route, [])
  );
  await page.goto(scopedPath("agents/roster"));
  await page.getByRole("button", { name: "New agent", exact: true }).waitFor();
}

/** Move focus out of text fields onto a plain button, as a keyboard user would. */
async function blurFocus(page: Page) {
  const button = page.getByRole("button", {
    name: /^(New agent|Open terminal|Close terminal)$/,
  });
  await button.first().focus();
}

test("⌘/ opens the keyboard shortcuts sheet and ⌘B collapses navigation", async ({
  page,
}) => {
  await openRoster(page);
  await blurFocus(page);

  await page.keyboard.press("ControlOrMeta+/");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByText("Toggle terminal", { exact: true })
  ).toBeVisible();
  await expect(
    sheet.getByText("Open command palette", { exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  await page.getByRole("button", { name: "User menu" }).click();
  await page.getByRole("menuitem", { name: /Keyboard Shortcuts/ }).click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveCSS("pointer-events", "none");

  const sidebar = page.getByTestId("app-sidebar");
  await expect(sidebar).toHaveAttribute("data-compact", "false");
  await blurFocus(page);
  await page.keyboard.press("ControlOrMeta+b");
  await expect(sidebar).toHaveAttribute("data-compact", "true");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(sidebar).toHaveAttribute("data-compact", "false");

  // Two presses with no time between them, not even a task boundary: each
  // must commit before the next arrives and act on the state it produced.
  const statesAfterEachPress = await page.evaluate(() => {
    const mac = navigator.platform.includes("Mac");
    const aside = document.querySelector('[data-testid="app-sidebar"]');
    const press = () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "b",
          code: "KeyB",
          metaKey: mac,
          ctrlKey: !mac,
          bubbles: true,
          cancelable: true,
        })
      );
      return aside?.getAttribute("data-compact");
    };
    return [press(), press()];
  });
  expect(statesAfterEachPress).toEqual(["true", "false"]);
});

test("palette navigates to current destinations and opens the shortcuts sheet", async ({
  page,
}) => {
  await openRoster(page);
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog");
  const navigate = palette.getByRole("group", { name: "Navigate" });
  for (const label of [
    "Command Center",
    "Automations",
    "Delivery",
    "Connections",
  ]) {
    await expect(navigate.getByRole("option", { name: label })).toBeVisible();
  }
  await expect(navigate.getByRole("option", { name: "Workflows" })).toHaveCount(
    0
  );

  await palette.getByRole("combobox").fill("workflows");
  await expect(
    navigate.getByRole("option", { name: "Automations" })
  ).toBeVisible();
  await palette.getByRole("combobox").press("Enter");
  await expect(page).toHaveURL(new RegExp(`${scopedPath("automations")}$`));

  await page.keyboard.press("ControlOrMeta+k");
  await palette.getByRole("combobox").fill("keyboard");
  const action = palette.getByRole("option", { name: /Keyboard shortcuts/ });
  await expect(
    action.locator('[data-shortcut="keyboard-shortcuts"]')
  ).toBeVisible();
  await action.click();
  await expect(
    page.getByRole("dialog", { name: "Keyboard shortcuts" })
  ).toBeVisible();
});

test("Command Center shortcuts drive the terminal, tool panes, and sessions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await mockControlWorkspace(page);
  const composer = page.getByRole("textbox", {
    name: "Ask for follow-up changes",
  });
  await expect(composer).toBeVisible();
  const terminal = page.getByRole("region", { name: "Task terminal" });

  await composer.click();
  await page.keyboard.press("ControlOrMeta+j");
  await expect(terminal).toBeVisible();
  await page.keyboard.press("ControlOrMeta+j");
  await expect(terminal).toBeHidden();

  await blurFocus(page);
  await page.keyboard.press("ControlOrMeta+Shift+P");
  const panel = page.getByRole("complementary", { name: "Task tools" });
  await expect(panel).toContainText("Update welcome copy");
  await expect(
    page.getByRole("button", { name: "Open plan", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ControlOrMeta+Shift+C");
  await expect(
    page.getByRole("button", { name: "Open changes", exact: true })
  ).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("ControlOrMeta+j");
  await expect(terminal).toBeVisible();
  const terminalTab = terminal.getByRole("tab", {
    name: "Terminal",
    exact: true,
  });
  await expect(terminalTab).toHaveAttribute("aria-selected", "true");
  // With another drawer tab showing, ⌘J switches to the terminal instead of closing.
  await terminal.getByRole("tab", { name: /^Commands/ }).click();
  await blurFocus(page);
  await page.keyboard.press("ControlOrMeta+j");
  await expect(terminal).toBeVisible();
  await expect(terminalTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(terminal).toBeHidden();

  await page.keyboard.press("ControlOrMeta+2");
  await expect(page).toHaveURL(/\/control\?mission=task-two$/);
  await page.keyboard.press("ControlOrMeta+[");
  await expect(page).toHaveURL(/\/control\?mission=task-one$/);
  await page.keyboard.press("ControlOrMeta+]");
  await expect(page).toHaveURL(/\/control\?mission=task-two$/);

  // At the end of the list ⌘] still belongs to Command Center: the browser
  // must not treat it as history Forward.
  await page.evaluate(() => {
    window.addEventListener("keydown", (event) => {
      if (event.key === "]" || event.key === "[")
        document.body.setAttribute(
          "data-bracket-prevented",
          String(event.defaultPrevented)
        );
    });
  });
  await page.keyboard.press("ControlOrMeta+]");
  await expect(page.locator("body")).toHaveAttribute(
    "data-bracket-prevented",
    "true"
  );
  await expect(page).toHaveURL(/\/control\?mission=task-two$/);

  await composer.fill("Typing ⌘1 here must not switch sessions");
  await composer.press("ControlOrMeta+1");
  await expect(page).toHaveURL(/\/control\?mission=task-two$/);

  // In the composer ⌘[ neither switches sessions nor reaches browser Back.
  await page.evaluate(() =>
    document.body.removeAttribute("data-bracket-prevented")
  );
  await composer.press("ControlOrMeta+[");
  await expect(page.locator("body")).toHaveAttribute(
    "data-bracket-prevented",
    "true"
  );
  await expect(page).toHaveURL(/\/control\?mission=task-two$/);
  await expect(composer).toHaveValue("Typing ⌘1 here must not switch sessions");
});
