import { expect, test, type Locator, type Page } from "@playwright/test";
import type { McpServer } from "@/components/settings/mcp-servers/types";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockSettingsShell,
} from "./helpers/billing-settings-fixtures";
import { model } from "./helpers/theme-settings-fixtures";

// Computed sizes retry until layout settles; a bounding box read
// mid-transition is off by a hundred-thousandth of a pixel.
const px = (locator: Locator, property: "height" | "width", size: number) =>
  expect(locator).toHaveCSS(property, `${size}px`);

const gridColumns = (locator: Locator) =>
  locator.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(" ").length
  );

const pageWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

const fallback = { ...model, id: "openai/one", name: "One" };
const spare = { ...model, id: "openai/two", name: "Two" };
const catalog = [model, fallback, spare];

async function openModels(page: Page, path: string) {
  await enableScopedE2EAuth(page);
  await mockSettingsShell(page);
  await page.route("**/api/models", (route) =>
    fulfillJson(route, { models: catalog, catalog })
  );
  await page.route("**/api/models/provider-icons", (route) =>
    fulfillJson(route, { providers: [] })
  );
  await page.route("**/api/settings/model-chain", (route) =>
    fulfillJson(route, { primary: model.id, fallbacks: [fallback.id] })
  );
  await page.route("**/api/settings/model-targets", (route) =>
    fulfillJson(route, {
      surfaces: ["chat", "slack", "cli", "control", "agents"].map((id) => ({
        id,
        model: model.id,
        followsPrimary: id !== "slack",
      })),
    })
  );
  await page.goto(scopedPath(path));
}

const connection = {
  id: "conn-linear",
  user_id: "user-1",
  name: "Linear",
  type: "mcp_server",
  base_url: null,
  auth_type: "oauth",
  auth_header: null,
  mcp_transport: "http",
  mcp_url: "https://mcp.linear.app/mcp",
  description: "Issues, projects, cycles, and team workflows",
  is_enabled: true,
  approval_mode: "auto",
  health_status: "healthy",
  scope: "global",
  repo_id: null,
  oauth_client_id: null,
  oauth_authorize_url: null,
  oauth_token_url: null,
  oauth_scopes: null,
  oauth_authorized_at: "2026-12-01T10:00:00Z",
  oauth_token_expires_at: null,
  source_preset: "linear",
  last_tested_at: "2026-12-04T10:00:00Z",
  last_test_error: null,
  last_test_http_status: 200,
  last_test_tool_count: 38,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-04T10:00:00Z",
};

const server: McpServer = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Documentation",
  enabled: true,
  transport: "http",
  command: null,
  args: [],
  envPlain: {},
  envSecretNames: [],
  url: "https://docs.example.com/mcp",
  headerPlain: {},
  headerSecretNames: ["Authorization"],
  extra: {},
  createdAt: "2026-09-22T01:00:00Z",
  updatedAt: "2026-09-22T01:00:00Z",
};

async function openConnections(page: Page, query = "") {
  await enableScopedE2EAuth(page);
  await mockSettingsShell(page);
  await page.route("**/api/connections", (route) =>
    fulfillJson(route, { connections: [connection] })
  );
  await page.route("**/api/mcp-servers", (route) =>
    fulfillJson(route, { servers: [server] })
  );
  await page.goto(scopedPath(`connections${query}`));
}

test.describe("Models on the kit", () => {
  test("desktop: 28px tabs and filters, four tiles, 44px rows and the floating chain bar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openModels(page, "models/catalog");

    await expect(
      page.getByRole("heading", { level: 1, name: "Models" })
    ).toBeVisible();
    await px(page.getByTestId("models-tab-catalog"), "height", 28);
    expect(await gridColumns(page.getByTestId("models-tiles"))).toBe(4);
    await expect(
      page.getByTestId("models-recommendation-freshness")
    ).toContainText("3 of 3 models");
    await px(
      page.locator(".app-search", { has: page.getByTestId("models-search") }),
      "height",
      28
    );
    await px(page.getByTestId("models-provider-filter"), "height", 28);
    const row = page.getByTestId("models-row").first();
    await px(row, "height", 44);
    await expect(row).toContainText(model.id);
    await expect(row).toContainText("OpenAI");
    // Board columns: 20 / 1fr / 88 / 56 / 76 / 84 / 128 / 40.
    const cols = await row.evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(" ")
    );
    expect(cols.at(-2)).toBe("128px");
    expect(cols[2]).toBe("88px");

    await page.getByTestId(`models-add-fallback-${spare.id}`).click();
    const bar = page.getByTestId("models-chain-draft-bar");
    await expect(bar).toHaveCSS("position", "sticky");
    await expect(bar).toContainText("Routing chain changed");
    await expect(page.getByTestId("models-draft-indicator")).toBeVisible();
  });

  test("desktop: configuration is two columns; chain rows carry grip, picker with provider, state icon", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openModels(page, "models/configuration");

    expect(await gridColumns(page.getByTestId("models-configuration"))).toBe(2);
    const chain = page.getByRole("region", { name: "Default and fallbacks" });
    await expect(chain).toContainText("1 of 4 fallbacks");
    const primary = chain.getByRole("button", { name: "Primary", exact: true });
    await px(primary, "height", 28);
    await px(primary, "width", 380);
    await expect(primary).toContainText("OpenAI");
    await expect(chain.getByText("Ready", { exact: true })).toHaveCount(2);
    await px(
      chain.getByRole("button", { name: "Reorder fallback 1" }),
      "width",
      16
    );
    const steps = page
      .getByTestId("models-routing-preview")
      .getByRole("listitem");
    await expect(steps).toHaveCount(2);
    await px(steps.first(), "height", 44);
    await expect(steps.first()).toContainText("Primary · OpenAI");
    const surfaces = page.getByRole("region", { name: "Defaults by surface" });
    await expect(surfaces).toContainText("1 override");
    // No empty status strip under the last surface.
    await expect(surfaces.locator(".border-t")).toHaveCount(0);

    // The foot names what the draft changes.
    await chain
      .getByRole("button", { name: "Add a fallback", exact: true })
      .click();
    await page.getByRole("option", { name: spare.name, exact: true }).click();
    await expect(chain.getByRole("status")).toHaveText(
      `Unsaved changes. ${spare.name} added as fallback 2.`
    );
    await expect(chain.getByText("2 / 4", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Catalog policy" })
    ).toBeVisible();
  });

  test("phone: tiles go two-up, rows become cards, the chain bar spans the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openModels(page, "models/catalog");

    await expect(page.locator(".app-chrome-title")).toHaveText("Models");
    expect(await gridColumns(page.getByTestId("models-tiles"))).toBe(2);
    const row = page.getByTestId("models-row").first();
    await expect(row).toHaveCSS("display", "flex");
    // Card: name and switch, then one summary line with display names.
    await expect(row.getByTestId("models-row-summary")).toHaveText(
      "OpenAI · 400k · $1.25 / $10.00"
    );
    expect((await row.boundingBox())!.height).toBeLessThanOrEqual(70);
    await expect(row.getByText(model.id)).toBeHidden();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
    // Tiles show label and value only.
    await expect(
      page.getByTestId("models-tiles").getByText("Synced from AI Gateway")
    ).toBeHidden();

    // One search field and one Filters control; the rest lives in a sheet.
    await expect(page.getByTestId("models-provider-filter")).toBeHidden();
    const search = page.locator(".app-search", {
      has: page.getByTestId("models-search"),
    });
    expect((await search.boundingBox())!.width).toBeGreaterThan(240);
    const filters = page.getByTestId("models-filters-open");
    await px(filters, "height", 28);
    const toolbarTop = (await search.boundingBox())!.y;
    expect((await filters.boundingBox())!.y).toBe(toolbarTop);
    await filters.click();
    const sheet = page.getByTestId("models-filters-sheet");
    await expect(sheet.getByRole("heading", { name: "Filters" })).toBeVisible();
    await px(sheet.getByTestId("models-sheet-provider-filter"), "height", 40);
    // Each visible label points at its select.
    await sheet.getByText("Pricing", { exact: true }).click();
    await expect(
      sheet.getByTestId("models-sheet-pricing-filter")
    ).toBeFocused();
    await sheet
      .getByTestId("models-sheet-provider-filter")
      .selectOption("openai");
    await sheet.getByRole("button", { name: "Show results" }).click();
    await expect(sheet).toBeHidden();
    await expect(filters).toHaveAccessibleName("Filters, 1 active");

    await page.getByTestId(`models-row-menu-${spare.id}`).click();
    await page.getByTestId(`models-menu-add-fallback-${spare.id}`).click();
    const bounds = await page
      .getByTestId("models-chain-draft-bar")
      .boundingBox();
    expect(bounds?.width).toBe(390);
    await px(
      page
        .getByTestId("models-chain-draft-bar")
        .getByRole("button", { name: "Save chain" }),
      "height",
      40
    );
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });

  test("phone: chain rows keep the full model name, state as an icon, 40px foot buttons", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openModels(page, "models/configuration");

    const chain = page.getByRole("region", { name: "Default and fallbacks" });
    for (const name of ["Primary", "Fallback 1"]) {
      const picker = chain.getByRole("button", { name, exact: true });
      expect((await picker.boundingBox())!.width).toBeGreaterThan(150);
      const label = picker.locator("span").first();
      expect(
        await label.evaluate(
          (element) => element.scrollWidth <= element.clientWidth
        )
      ).toBe(true);
    }
    // Each surface is a ringed card with its picker under the name.
    const chat = page.getByTestId("surface-model-chat");
    await expect(chat).not.toHaveCSS("box-shadow", "none");
    const chatPicker = chat.getByRole("button", { name: "Web chat model" });
    expect((await chatPicker.boundingBox())!.y).toBeGreaterThan(
      (await chat.getByText("Web chat", { exact: true }).boundingBox())!.y + 20
    );
    // Request order is desktop only.
    await expect(page.getByTestId("models-routing-preview")).toBeHidden();
    // The state word is read out but only the icon shows.
    await px(chain.getByText("Ready", { exact: true }).first(), "width", 1);
    // Foot: text-button Discard, then a right-aligned Save chain pill.
    const save = chain.getByRole("button", { name: "Save chain" });
    const discard = chain.getByRole("button", { name: "Discard", exact: true });
    await px(save, "height", 40);
    await px(discard, "height", 40);
    const saveBox = (await save.boundingBox())!;
    const discardBox = (await discard.boundingBox())!;
    expect(saveBox.width).toBeLessThan(130);
    expect(discardBox.x + discardBox.width).toBeLessThanOrEqual(saveBox.x);
    const panel = (await chain.boundingBox())!;
    expect(
      panel.x + panel.width - (saveBox.x + saveBox.width)
    ).toBeLessThanOrEqual(12);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);
  });
});

test.describe("Connections on the kit", () => {
  test("desktop: 28px tabs, presets three across beside the Slack panel, 44px rows, server cards", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.setFixedTime(new Date("2026-12-04T14:00:00Z"));
    await openConnections(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Connections" })
    ).toBeVisible();
    await px(page.getByRole("tab", { name: "Integrations" }), "height", 28);
    expect(
      await gridColumns(page.getByTestId("connections-integrations"))
    ).toBe(2);
    expect(await gridColumns(page.getByTestId("connections-presets"))).toBe(3);
    const row = page.locator(`[data-connection-id="${connection.id}"]`);
    await px(row, "height", 44);
    await expect(row).toContainText("38 tools");
    // Board row: state icon, name and chips only, relative test time at the end.
    await expect(row).not.toContainText("preset ·");
    // The fixture was tested at 10:00; the clock is pinned to 14:00.
    await expect(row).toContainText("Tested 4h ago");
    await expect(row.getByRole("img", { name: "Healthy" })).toBeVisible();
    // Slack takes a 360px column; tabs carry their counts.
    await px(page.getByTestId("connections-slack"), "width", 360);
    await expect(page.getByRole("tab", { name: "Integrations" })).toContainText(
      "1"
    );
    // The add form opens on MCP Server with browser sign-in.
    await expect(
      page
        .getByRole("group", { name: "Connection type" })
        .getByRole("button", { name: "MCP Server", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("connections-slack")).toContainText(
      "Install to Slack"
    );
    await px(
      page.getByRole("button", { name: "Add and sign in" }),
      "height",
      28
    );

    await page.getByRole("tab", { name: "MCP servers", exact: true }).click();
    await expect(page.getByRole("tab", { name: "MCP servers" })).toContainText(
      "1"
    );
    await px(page.getByRole("button", { name: "Add server" }), "height", 28);
    const card = page.getByTestId(`mcp-server-${server.id}`);
    await expect(card).toContainText("https://docs.example.com/mcp");
    await expect(card).toContainText("1 saved secret");
    await expect(
      card.getByRole("switch", { name: "Documentation enabled" })
    ).toBeChecked();
    await px(
      card.getByRole("button", { name: "Test connection", exact: true }),
      "height",
      28
    );
  });

  test("phone: presets two-up, the table stacks, both tabs fit the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openConnections(page);

    await expect(page.locator(".app-chrome-title")).toHaveText("Connections");
    expect(
      await gridColumns(page.getByTestId("connections-integrations"))
    ).toBe(1);
    expect(await gridColumns(page.getByTestId("connections-presets"))).toBe(2);
    const row = page.locator(`[data-connection-id="${connection.id}"]`);
    await expect(row).toHaveCSS("display", "flex");
    await expect(row).toContainText("Linear");
    // Two-line card: name, then type and detail; no last-tested line.
    await expect(row).toContainText("MCP Server · 38 tools detected");
    await expect(row.getByText(/^Tested /)).toBeHidden();
    expect((await row.boundingBox())!.height).toBeLessThanOrEqual(70);
    await px(
      page.getByRole("button", { name: "Add and sign in" }),
      "height",
      40
    );
    // The type control spans the form as two equal 24px segments in its
    // 28px track, as the board draws it.
    const types = page.getByRole("group", { name: "Connection type" });
    await px(types, "height", 28);
    await px(types.getByRole("button").first(), "height", 24);
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    // Preset names never truncate: the add control is a 28px plus.
    const presets = page.getByTestId("connections-presets");
    await px(
      presets.getByRole("button", { name: "Add Browserbase" }),
      "width",
      28
    );
    for (const id of ["browserbase", "sanity", "trigger"]) {
      const name = page
        .getByTestId(`settings-preset-${id}`)
        .locator(".truncate")
        .first();
      expect(
        await name.evaluate(
          (element) => element.scrollWidth <= element.clientWidth
        )
      ).toBe(true);
    }
    // The odd last card spans both columns.
    const cards = presets.locator(":scope > div");
    const last = await cards.last().boundingBox();
    const first = await cards.first().boundingBox();
    expect(last!.width).toBeGreaterThan(first!.width * 1.9);

    // Integrations has no page action, so the phone chrome carries none.
    await expect(
      page.locator(".app-chrome").getByRole("button", { name: "Add server" })
    ).toHaveCount(0);

    await page.getByRole("tab", { name: "MCP servers", exact: true }).click();
    await expect(page.getByTestId(`mcp-server-${server.id}`)).toBeVisible();
    await expect(
      page.getByTestId(`mcp-server-${server.id}`).getByText(/^Updated /)
    ).toBeHidden();
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    // MCP servers: "Add server" is the chrome's pill, not a page button.
    const addServer = page
      .locator(".app-chrome")
      .getByRole("button", { name: "Add server" });
    await px(addServer, "height", 28);
    const pill = await addServer.boundingBox();
    expect(pill!.x + pill!.width).toBeGreaterThan(390 - 24);
    await expect(
      page
        .getByTestId("mcp-servers")
        .getByRole("button", { name: "Add server" })
    ).toBeHidden();
    // The count chips scroll edge to edge but start on the 16px gutter.
    const chip = page.getByTestId("mcp-servers").getByText("1 enabled");
    expect((await chip.boundingBox())!.x).toBeGreaterThanOrEqual(16);
    await addServer.click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("the enable switch sends a partial PATCH and holds the stored value on failure", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enableScopedE2EAuth(page);
    await mockSettingsShell(page);
    await page.route("**/api/connections", (route) =>
      fulfillJson(route, { connections: [] })
    );
    let stored = server;
    const bodies: unknown[] = [];
    let failNext = false;
    await page.route("**/api/mcp-servers", (route) =>
      fulfillJson(route, { servers: [stored] })
    );
    await page.route(`**/api/mcp-servers/${server.id}`, (route) => {
      bodies.push(route.request().postDataJSON());
      if (failNext) {
        return fulfillJson(
          route,
          { error: "Could not update the server." },
          500
        );
      }
      stored = { ...stored, enabled: !stored.enabled };
      return fulfillJson(route, { server: stored });
    });
    await page.goto(scopedPath("connections?tab=mcp"));

    const card = page.getByTestId(`mcp-server-${server.id}`);
    const toggle = card.getByRole("switch", { name: "Documentation enabled" });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    // The switch alone shows the state; no Disabled chip beside it.
    await expect(card.getByText("Disabled", { exact: true })).toHaveCount(0);
    expect(bodies).toEqual([{ enabled: false }]);

    failNext = true;
    await toggle.click();
    await expect(page.getByTestId("mcp-servers").getByRole("alert")).toHaveText(
      "Could not update the server."
    );
    await expect(toggle).not.toBeChecked();
    expect(bodies).toEqual([{ enabled: false }, { enabled: true }]);
  });
});
