import { linkedVercelCapability } from "./activation-fixtures";
import type { Page, Route } from "@playwright/test";
import { expect } from "@playwright/test";

export const modelId = "openai/gpt-5.4";

export type TestThemePreference = "dark" | "light" | "system";

export const connectedUser = {
  id: "user-1",
  email: "alex@example.com",
  username: "alex",
  name: "Alex",
  avatar_url: "https://example.com/avatar.png",
  github_connected: true,
  github_app_connected: true,
  github_app_available: true,
  github_connection_mode: "app" as const,
  platform_access: {
    allowPlatformAi: true,
    allowPlatformSandbox: true,
  },
  vercel: linkedVercelCapability,
};

export const model = {
  id: modelId,
  provider: "openai",
  name: "GPT-5.4",
  context_length: 400000,
  pricing_input: 0.00000125,
  pricing_output: 0.00001,
  capabilities: ["reasoning", "tool-calling"],
  is_available: true,
  is_enabled: true,
};

export const workspace = {
  id: "workspace-1",
  user_id: "user-1",
  name: "Core",
  description: "Main project workspace",
  is_default: true,
  created_at: "2026-03-27T00:00:00.000Z",
  updated_at: "2026-03-27T00:00:00.000Z",
};

export const repo = {
  id: "repo-1",
  user_id: "user-1",
  workspace_id: workspace.id,
  full_name: "acme/credit-renew",
  owner: "acme",
  name: "credit-renew",
  default_branch: "main",
  github_id: 101,
  github_installation_id: 202,
  github_has_app_installation: true,
  github_app_covered: true,
  github_triggerable: true,
  is_favorite: true,
  root_directory: "web",
  created_at: "2026-03-27T00:00:00.000Z",
};

export async function fulfillJson(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

export async function mockSettingsPageData(
  page: Page,
  installations: unknown[] = [],
  ownerTargets: unknown[] = [],
  userData: unknown = connectedUser
) {
  await page.route("**/api/auth/user", (route) =>
    fulfillJson(route, { user: userData })
  );
  await page.route(/\/api\/settings(?:\?.*)?$/, (route) =>
    fulfillJson(route, { default_model: modelId, theme: "light" })
  );
  await page.route("**/api/models", (route) =>
    fulfillJson(route, { models: [model], catalog: [model] })
  );
  await page.route("**/api/github/installations", (route) =>
    fulfillJson(route, installations)
  );
  await page.route("**/api/github/owners", (route) =>
    fulfillJson(route, ownerTargets)
  );
  await page.route("**/api/connections", (route) =>
    fulfillJson(route, { connections: [] })
  );
  await page.route("**/api/settings/keys", (route) =>
    fulfillJson(route, { keys: [] })
  );
  await page.route("**/api/workspaces", (route) =>
    fulfillJson(route, [workspace])
  );
  await page.route(/\/api\/repos(?:\?.*)?$/, (route) =>
    fulfillJson(route, [repo])
  );
  await page.route("**/api/agents", (route) => fulfillJson(route, []));
  await page.route("**/api/assignments", (route) => fulfillJson(route, []));
  await page.route("**/api/sandbox", (route) =>
    fulfillJson(route, { sandboxes: [] })
  );
}

export async function readSearchInputTheme(page: Page) {
  return page.getByPlaceholder("Search repositories…").evaluate((element) => {
    // Kit surfaces are translucent washes over the page, so paint every
    // ancestor's background first and read the composited pixel.
    const backdrop: string[] = [];
    for (let node = element.parentElement; node; node = node.parentElement) {
      backdrop.unshift(getComputedStyle(node).backgroundColor);
    }
    const readColor = (value: string) => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is required to read theme colors");
      context.fillStyle = "#010203";
      context.fillStyle = value;
      const normalized = context.fillStyle;
      context.fillStyle = "#040506";
      context.fillStyle = value;
      if (context.fillStyle !== normalized) {
        throw new Error(`Canvas could not parse theme color: ${value}`);
      }
      for (const layer of backdrop) {
        context.fillStyle = layer;
        context.fillRect(0, 0, 1, 1);
      }
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
      return {
        color: `rgb(${red}, ${green}, ${blue})`,
        brightness: (red + green + blue) / 3,
      };
    };

    // The kit search field paints its background on the wrapper, not the input.
    const surface = element.closest(".app-search") ?? element;
    const styles = getComputedStyle(element);
    const rawBackground = getComputedStyle(surface).backgroundColor;
    const rawForeground = styles.color;
    const background = readColor(rawBackground);
    const foreground = readColor(rawForeground);

    return {
      rawBackground,
      rawForeground,
      background: background.color,
      foreground: foreground.color,
      backgroundBrightness: background.brightness,
      foregroundBrightness: foreground.brightness,
    };
  });
}

export async function selectThemeFromUserMenu(
  page: Page,
  theme: TestThemePreference
) {
  await page.getByRole("button", { name: "User menu" }).click();
  await page.getByTestId(`theme-switcher-${theme}`).click();
  // Close the dropdown - theme switcher uses stopPropagation to stay open
  await page.keyboard.press("Escape");
}

export async function expectDocumentTheme(page: Page, theme: "dark" | "light") {
  const html = page.locator("html");
  await expect(html).toHaveClass(new RegExp(`(^| )${theme}( |$)`));
  await expect(html).not.toHaveClass(
    new RegExp(`(^| )${theme === "dark" ? "light" : "dark"}( |$)`)
  );
}
