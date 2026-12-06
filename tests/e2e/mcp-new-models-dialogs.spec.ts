import { expect, test, type Locator, type Page } from "@playwright/test";
import type { McpServer } from "@/components/settings/mcp-servers/types";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockSettingsShell,
} from "./helpers/billing-settings-fixtures";
import { model } from "./helpers/theme-settings-fixtures";

// Boxes are read after the dialog's zoom-in settles.
async function box(locator: Locator) {
  await expect(locator).toBeVisible();
  const value = await locator.boundingBox();
  if (!value) throw new Error("element has no box");
  return value;
}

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

async function openEditDialog(page: Page, patches: unknown[] = []) {
  await enableScopedE2EAuth(page);
  await mockSettingsShell(page);
  await page.route("**/api/mcp-servers", (route) =>
    fulfillJson(route, { servers: [server] })
  );
  await page.route(`**/api/mcp-servers/${server.id}/test`, (route) =>
    fulfillJson(route, {
      status: "success",
      enabled: true,
      checkedAt: "2026-12-05T10:00:00Z",
      serverUpdatedAt: server.updatedAt,
      tools: [
        { name: "search_docs", approval: "auto" },
        { name: "publish", approval: "prompt" },
      ],
    })
  );
  await page.route(`**/api/mcp-servers/${server.id}`, (route) => {
    patches.push(route.request().postDataJSON());
    return fulfillJson(route, { server });
  });
  await page.goto(scopedPath("connections?tab=mcp"));
  await page
    .getByTestId(`mcp-server-${server.id}`)
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Edit MCP server" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("MCP server dialog", () => {
  test("desktop: transport segments, a four-part saved-secret row, Test connection in the foot", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const patches: unknown[] = [];
    const dialog = await openEditDialog(page, patches);

    // Opens on the dialog itself; the name is not pre-selected.
    await expect(dialog).toBeFocused();
    const name = dialog.getByRole("textbox", { name: "Name", exact: true });
    expect(
      await name.evaluate(
        (input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!
      )
    ).toBe(0);

    const transport = dialog.getByRole("group", { name: "Transport" });
    await expect(
      transport.getByRole("button", { name: "Streamable HTTP" })
    ).toHaveAttribute("aria-pressed", "true");

    // Name, value, Saved, X: no secret switch, no Clear saved secret button.
    const row = dialog.getByTestId("mcp-kv-row");
    const value = row.getByPlaceholder(
      "Saved secret · enter a value to overwrite"
    );
    await expect(value).toHaveCSS("height", "28px");
    await expect(row.getByText("Saved", { exact: true })).toBeVisible();
    await expect(row.getByRole("switch")).toHaveCount(0);
    await expect(row.getByPlaceholder("Header name")).toHaveCSS(
      "width",
      "180px"
    );

    const test = dialog.getByRole("button", { name: "Test connection" });
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    const save = dialog.getByRole("button", { name: "Save changes" });
    const testBox = await box(test);
    const cancelBox = await box(cancel);
    expect(testBox.x).toBeLessThan(cancelBox.x - 100);
    expect((await box(save)).x).toBeGreaterThan(cancelBox.x);

    await test.click();
    await expect(dialog.getByRole("status")).toHaveText(
      "Connection test passed. 2 tools found, listed under Tool permissions."
    );
    await expect(
      dialog.getByRole("combobox", { name: "Approval for search_docs" })
    ).toBeVisible();

    // Clearing the saved secret is a pending edit: the X becomes Keep, the
    // row says what happens on save, and the test waits for the save.
    await row.getByRole("button", { name: "Clear Authorization" }).click();
    await expect(row).toContainText(
      "This saved secret will be deleted when you save."
    );
    await expect(
      row.getByRole("button", { name: "Keep Authorization" })
    ).toBeVisible();
    await expect(test).toBeDisabled();
    // The earlier result gives way to why the test is unavailable.
    await expect(dialog.getByRole("status")).toHaveText(
      "Save your changes to test them."
    );

    // Saving deletes the secret: the X used to drop the row from the form
    // only, so the PATCH carried no operation and the secret stayed saved.
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect
      .poll(() => patches)
      .toEqual([
        expect.objectContaining({ headerSecrets: { Authorization: null } }),
      ]);
  });

  test("phone: the saved secret spans the row, transport halves, Test connection and Save share the foot", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = await openEditDialog(page);

    const row = dialog.getByTestId("mcp-kv-row");
    const nameBox = await box(row.getByPlaceholder("Header name"));
    const value = row.getByPlaceholder(
      "Saved secret · enter a value to overwrite"
    );
    await expect(value).toHaveCSS("height", "40px");
    const valueBox = await box(value);
    expect(valueBox.y).toBeGreaterThan(nameBox.y + nameBox.height - 1);
    expect(valueBox.width).toBeGreaterThan(220);

    const transport = dialog.getByRole("group", { name: "Transport" });
    await expect(transport).toHaveCSS("height", "28px");
    const segments = transport.getByRole("button");
    await expect(segments.first()).toHaveCSS("height", "24px");
    const first = await box(segments.first());
    const second = await box(segments.last());
    expect(Math.abs(first.width - second.width)).toBeLessThanOrEqual(1);
    expect(first.width + second.width).toBeGreaterThan(330);

    const test = await box(
      dialog.getByRole("button", { name: "Test connection" })
    );
    const save = await box(
      dialog.getByRole("button", { name: "Save changes" })
    );
    expect(test.height).toBe(40);
    expect(Math.abs(test.y - save.y)).toBeLessThanOrEqual(1);
    await expect(
      dialog.getByRole("button", { name: "Cancel", exact: true })
    ).toBeHidden();
  });
});

async function openNewModels(page: Page, patches: unknown[] = []) {
  await enableScopedE2EAuth(page);
  await mockSettingsShell(page);
  const opus = {
    ...model,
    id: "anthropic/claude-opus-5-5",
    name: "Claude Opus 5.5",
    provider: "anthropic",
    context_length: 200_000,
    pricing_input: 0.000005,
    pricing_output: 0.000025,
    is_enabled: true,
  };
  await page.route("**/api/models", (route) => {
    if (route.request().method() === "PATCH") {
      patches.push(route.request().postDataJSON());
      return fulfillJson(route, { ok: true });
    }
    return fulfillJson(route, { models: [opus], catalog: [opus] });
  });
  await page.route("**/api/models/new-arrivals", (route) =>
    fulfillJson(route, {
      autoEnable: true,
      models: [
        { id: opus.id, name: opus.name, provider: "anthropic" },
        { id: "zai/glm-5-3", name: "GLM 5.3", provider: "zai" },
      ],
    })
  );
  await page.goto(scopedPath("settings?tab=billing"));
  const dialog = page.getByRole("dialog", {
    name: "2 new models are ready to use",
  });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("New models dialog", () => {
  test("desktop: rows carry provider, context and prices with a switch; the link goes to Configuration", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const patches: unknown[] = [];
    const dialog = await openNewModels(page, patches);

    await expect(
      dialog.getByTestId("new-model-anthropic/claude-opus-5-5")
    ).toContainText("Anthropic · 200k context · $5.00 in / $25.00 out per 1M");
    const opusSwitch = dialog.getByRole("switch", {
      name: "Claude Opus 5.5 enabled",
    });
    await expect(opusSwitch).toBeChecked();
    // Turning a model off saves its preference in place.
    await opusSwitch.click();
    await expect
      .poll(() => patches)
      .toEqual([{ model_id: "anthropic/claude-opus-5-5", is_enabled: false }]);
    await expect(dialog.getByTestId("new-model-zai/glm-5-3")).toContainText(
      "Z.ai"
    );
    await expect(
      dialog.getByRole("link", { name: "Models → Configuration" })
    ).toHaveAttribute("href", /\/models\/configuration$/);

    const hide = await box(
      dialog.getByRole("button", { name: "Don't show again" })
    );
    const gotIt = await box(dialog.getByRole("button", { name: "Got it" }));
    expect(Math.abs(hide.y - gotIt.y)).toBeLessThanOrEqual(1);
    expect(hide.x).toBeLessThan(gotIt.x);
  });

  test("phone: the three foot buttons stack full width with Got it on top", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = await openNewModels(page);

    const gotIt = await box(dialog.getByRole("button", { name: "Got it" }));
    const stop = await box(
      dialog.getByRole("button", { name: "Stop auto-adding new models" })
    );
    const hide = await box(
      dialog.getByRole("button", { name: "Don't show again" })
    );
    expect(gotIt.y).toBeLessThan(stop.y);
    expect(stop.y).toBeLessThan(hide.y);
    for (const button of [gotIt, stop, hide]) {
      expect(button.height).toBe(40);
      expect(button.width).toBeGreaterThan(340);
    }
    // The foot pins to the bottom edge.
    expect(Math.round(hide.y + hide.height)).toBeGreaterThan(844 - 24);
  });
});
