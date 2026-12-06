// Layout pins for Billing and team Models against the board: plan tiles
// with their unit on the meta line, Manage plan in the page head, the usage
// table's five columns, one Payment method and invoices card; the allowlist
// toolbar with a provider select, ghost bulk actions, display-name groups,
// and Save in the page head (a full-width last row on a phone).
import type { Page } from "@playwright/test";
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

const model = (id: string, provider: string, name: string) => ({
  id,
  provider,
  name,
  context_length: 200_000,
  capabilities: ["tool-use"],
  is_available: true,
});

async function billing(page: Page) {
  await enableScopedE2EAuth(page);
  await page.route("**/api/billing/capacity", (route) =>
    fulfillJson(
      route,
      capacitySummary({
        billingDetails: {
          hasMoreInvoices: false,
          paymentMethod: {
            brand: "visa",
            last4: "4242",
            expMonth: 8,
            expYear: 2028,
          },
          invoices: [
            {
              id: "in_1",
              number: "MPX-0042",
              description: "Mogplex Plus",
              status: "paid",
              amountCents: 10_000,
              currency: "usd",
              createdAt: "2026-11-18T12:00:00.000Z",
              hostedInvoiceUrl: "https://invoice.example/in_1",
              invoicePdfUrl: null,
            },
          ],
        },
      })
    )
  );
  await page.goto(scopedPath("settings/billing"));
  await expect(
    page.getByRole("heading", { name: "Recent usage costs" })
  ).toBeVisible();
}

async function models(page: Page) {
  await mockTeamSettings(page, "owner");
  await page.route(`**/api/teams/${TEAM.id}/models`, (route) =>
    fulfillJson(route, {
      modelAllowlist: ["anthropic/claude-sonnet-5", "openai/gpt-5.4"],
      viewer: { canManage: true },
    })
  );
  const catalog = [
    model("anthropic/claude-sonnet-5", "anthropic", "Claude Sonnet 5"),
    model("anthropic/claude-opus-5.5", "anthropic", "Claude Opus 5.5"),
    model("openai/gpt-5.4", "openai", "GPT-5.4"),
  ];
  await page.route("**/api/models", (route) =>
    fulfillJson(route, {
      models: catalog,
      catalog: catalog.map((item) => ({ ...item, is_enabled: true })),
    })
  );
  // Team Run checks sits under the allowlist on this page.
  await page.route(`**/api/teams/${TEAM.id}/decision-checks`, (route) =>
    fulfillJson(route, { enabled: true, viewer: { canManage: true } })
  );
  await page.goto(`${TEAM_SETTINGS_PATH}/models`);
  await expect(
    page.getByRole("switch", { name: "Restrict this team to selected models" })
  ).toBeVisible();
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Billing: tiles, Manage plan in the head, usage columns, one payment card", async ({
    page,
  }) => {
    await billing(page);
    const head = page.locator(".app-page-head");
    await expect(
      head.getByRole("button", { name: "Manage plan" })
    ).toBeVisible();
    await expect(
      head.getByRole("button", { name: "Manage plan" }).locator("svg")
    ).toBeVisible();
    await expect(
      page.getByText("Alex · billed monthly", { exact: true })
    ).toBeVisible();

    const tiles = page.locator(".app-stat-tiles");
    await expect(tiles).toContainText("$100.00per month");
    await expect(tiles).toContainText("Visa ending in 4242");
    await expect(tiles).toContainText("35 runs");
    await expect(tiles).toContainText("$10.00 purchased credit");

    const usage = page.getByRole("table", { name: "Recent usage costs" });
    await expect(usage.getByRole("columnheader")).toHaveText([
      "State",
      "Description",
      "Date",
      "Status",
      "Amount",
    ]);
    const cells = usage.getByRole("row").nth(1).getByRole("cell");
    await expect(cells.nth(0).locator('svg[data-state="done"]')).toBeVisible();
    await expect(usage.getByRole("row").nth(1)).toContainText("settled");

    const payment = page.getByRole("list", {
      name: "Payment method and invoices",
    });
    await expect(payment.getByRole("listitem")).toHaveCount(2);
    await expect(payment.getByRole("listitem").first()).toContainText(
      "Visa ending in 4242"
    );
    await expect(
      payment.getByRole("link", { name: "Invoice MPX-0042" })
    ).toBeVisible();
  });

  test("Models: provider select, ghost bulk actions, display-name groups, Save in the head", async ({
    page,
  }) => {
    await models(page);
    await expect(
      page
        .locator(".app-page-head")
        .getByRole("button", { name: "Save model allowlist" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save model allowlist" })
    ).toHaveCount(1);
    await expect(
      page.getByText("When off, members can run every model in the catalog.")
    ).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search models" });
    expect((await search.locator("..").boundingBox())!.width).toBe(256);
    await expect(page.locator(".app-set-group").first()).toContainText(
      "Anthropic"
    );
    await expect(page.locator(".app-set-group").first()).toContainText(
      "1 of 2"
    );
    await page.getByLabel("Provider", { exact: true }).selectOption("openai");
    await expect(page.getByRole("switch", { name: "GPT-5.4" })).toHaveCount(1);
    await expect(
      page.getByRole("switch", { name: "Claude Sonnet 5" })
    ).toHaveCount(0);
    await expect(page.locator(".app-set-group")).toHaveText(["OpenAI1 of 1"]);
    // With both filters narrowing to nothing, the hint names both.
    await search.fill("claude");
    await expect(
      page.getByText(
        "Clear the search and choose All providers to see the whole catalog."
      )
    ).toBeVisible();
    await search.fill("");
    // Below 1024px the select is hidden, so its choice stops filtering.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByRole("switch", { name: "Claude Sonnet 5" })
    ).toHaveCount(1);
    await page.setViewportSize({ width: 1440, height: 900 });
    // Ghost buttons, not bordered chips.
    const allowNone = page.getByRole("button", { name: "Allow none" });
    await expect(allowNone).toHaveAttribute("data-slot", "button");
    await expect(allowNone).not.toHaveClass(/app-chip/);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Models: search has its line, Save is the list's full-width last row", async ({
    page,
  }) => {
    await models(page);
    const search = page.getByRole("searchbox", { name: "Search models" });
    expect((await search.locator("..").boundingBox())!.width).toBe(390 - 32);
    await expect(page.getByLabel("Provider", { exact: true })).toBeHidden();
    const save = page.getByRole("button", { name: "Save model allowlist" });
    await expect(save).toHaveCount(1);
    await expect(save).toHaveCSS("height", "40px");
    // The list does not scroll inside itself on a phone, so Save is reachable
    // by scrolling the page.
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport();
    const list = page.locator(".app-set-card").filter({ has: save });
    await expect(list).toHaveCSS("overflow-y", "visible");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });

  test("Billing: the capacity dialog is a full-screen page with a pinned footer", async ({
    page,
  }) => {
    await billing(page);
    await page
      .getByRole("button", { name: "Manage Parallel agent runs +10" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Back" })).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.width).toBe(390);
    expect(box.height).toBe(844);
    for (const name of ["Decrease quantity", "Increase quantity"]) {
      await expect(dialog.getByRole("button", { name })).toHaveCSS(
        "height",
        "40px"
      );
    }
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    const review = dialog.getByRole("button", { name: "Review change" });
    const [cancelBox, reviewBox] = [
      (await cancel.boundingBox())!,
      (await review.boundingBox())!,
    ];
    // Equal-width 40px pills sharing the bottom row.
    expect(cancelBox.height).toBe(40);
    expect(Math.round(cancelBox.width)).toBe(Math.round(reviewBox.width));
    expect(cancelBox.y).toBe(reviewBox.y);
    expect(reviewBox.y + reviewBox.height).toBeGreaterThan(844 - 40);
  });

  test("Billing: Manage plan stays reachable in the plan section", async ({
    page,
  }) => {
    await billing(page);
    await expect(page.getByRole("button", { name: "Manage plan" })).toHaveCount(
      1
    );
    await expect(
      page.getByRole("button", { name: "Manage plan" })
    ).toBeVisible();
  });
});
