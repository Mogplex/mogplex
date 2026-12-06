// Layout pins for the auth shell (wave 6 of the app UI migration): the 64px
// header, the 400px panel, 40px fields and pills, the notice template and
// the phone frame. Everything renders without a database.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";

async function px(locator: Locator, property: string): Promise<number> {
  return locator.evaluate(
    (element, name) =>
      Number.parseFloat(getComputedStyle(element).getPropertyValue(name)),
    property
  );
}

async function width(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box");
  return box.width;
}

function panel(page: Page) {
  return page.locator(".auth-panel");
}

test.describe("auth shell on desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("sign in sits in a 400px panel under the 64px header with 40px controls", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByTestId("signin-form")).toBeVisible();

    const header = page.locator(".auth-nav");
    expect(await px(header, "height")).toBe(64);
    await expect(header.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Sign up" })).toBeVisible();
    await expect(
      header.getByRole("navigation", { name: "Main" })
    ).toBeVisible();

    expect(await width(panel(page))).toBe(400);
    expect(await px(panel(page), "padding-left")).toBe(32);
    const title = page.getByRole("heading", {
      level: 1,
      name: "Sign in to Mogplex",
    });
    expect(await px(title, "font-size")).toBe(24);
    expect(await px(title, "font-weight")).toBe(500);

    expect(await px(page.locator(".auth-input-wrap").first(), "height")).toBe(
      40
    );
    expect(await px(page.getByTestId("signin-submit"), "height")).toBe(40);
    expect(await px(page.getByTestId("auth-social-github"), "height")).toBe(40);
    expect(await width(page.getByTestId("auth-social-github"))).toBe(
      await width(page.getByTestId("auth-social-google"))
    );
    await expect(page.getByTestId("login-legal")).toHaveCSS(
      "text-align",
      "center"
    );
    await expect(
      page.getByRole("main").getByRole("link", { name: "Create an account" })
    ).toBeVisible();
    // No orange anywhere on the page.
    const accent = await page.evaluate(() =>
      [...document.querySelectorAll(".auth-shell *")].some((el) => {
        const { color, backgroundColor } = getComputedStyle(el);
        return (color + backgroundColor).includes("rgb(255, 75, 0)");
      })
    );
    expect(accent).toBe(false);
  });

  test("inline links lift off their sentence and the header lists the board's six links", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByTestId("signin-form")).toBeVisible();
    const color = (locator: Locator) =>
      locator.evaluate((el) => getComputedStyle(el).color);

    const nav = page.locator(".auth-nav").getByRole("navigation", {
      name: "Main",
    });
    await expect(nav.getByRole("link")).toHaveText([
      "Platform",
      "Developers",
      "Pricing",
      "Docs",
      "Changelog",
      "GitHub",
    ]);

    // Foot link is text-1 against the text-3 sentence; legal links are
    // text-3 against text-4; minor links and nav links are text-3.
    const foot = page.locator(".auth-foot").first();
    const footLink = foot.getByRole("link", { name: "Create an account" });
    expect(await color(footLink)).not.toBe(await color(foot));
    expect(await color(footLink)).toBe(
      await color(page.locator(".auth-title"))
    );
    const legal = page.getByTestId("login-legal");
    const legalLink = legal.getByRole("link").first();
    expect(await color(legalLink)).not.toBe(await color(legal));
    expect(await color(legalLink)).toBe(await color(foot));
    expect(await color(page.locator(".auth-minor").first())).toBe(
      await color(foot)
    );
    expect(await color(nav.getByRole("link").first())).toBe(await color(foot));

    await page.goto("/signup?plan=pro");
    const changePlan = page.getByTestId("plan-chip").getByRole("link");
    await expect(changePlan).toHaveCSS("text-decoration-line", "underline");
    // The rate-card link in the rule sentence is text-1 and plain.
    const rateCard = page.getByRole("link", {
      name: "See the full rate card.",
    });
    await expect(rateCard).toHaveCSS("text-decoration-line", "none");
    expect(await color(rateCard)).toBe(
      await color(page.locator(".auth-title"))
    );
    await expect(page.locator(".auth-title")).toHaveCSS(
      "overflow-wrap",
      "anywhere"
    );
  });

  test("sign up leads with GitHub as the primary and keeps the plan chip in the panel", async ({
    page,
  }) => {
    await page.goto("/signup?plan=pro");
    const github = page.getByTestId("auth-social-github");
    await expect(github).toBeVisible();
    const [primaryBg, secondaryBg] = await Promise.all([
      github.evaluate((el) => getComputedStyle(el).backgroundColor),
      page
        .getByTestId("auth-social-google")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(primaryBg).not.toBe(secondaryBg);
    const chip = page.getByTestId("plan-chip");
    await expect(chip).toContainText("Pro");
    await expect(chip).toContainText("Checkout comes after this step.");
    // The chip is inside the panel, above the buttons.
    const [chipBox, githubBox, panelBox] = await Promise.all([
      chip.boundingBox(),
      github.boundingBox(),
      panel(page).boundingBox(),
    ]);
    expect(chipBox!.y).toBeGreaterThan(panelBox!.y);
    expect(chipBox!.y).toBeLessThan(githubBox!.y);
    await expect(page.getByTestId("signup-legal")).toBeVisible();
    const foots = page.locator(".auth-foot");
    await expect(foots).toHaveCount(2);
    await expect(foots.nth(0)).toContainText("Already have an account?");
    await expect(foots.nth(1)).toContainText("Prefer to read the code first?");
  });

  test("notice routes share the template: alert panel, code line, one action, support foot", async ({
    page,
  }) => {
    await page.goto("/auth/error?code=invalid_state");
    const alert = page.locator(".auth-panel[role='alert']");
    await expect(alert).toBeVisible();
    await expect(
      alert.getByRole("heading", { level: 1, name: "Authentication error" })
    ).toBeVisible();
    await expect(alert.getByText("code · invalid_state")).toBeVisible();
    const action = alert.getByRole("link", { name: "Sign in again" });
    expect(await px(action, "height")).toBe(40);
    await expect(page.locator(".auth-foot")).toContainText("Still stuck?");
    expect(await width(alert)).toBe(400);

    await page.goto("/cli-auth");
    await expect(
      page
        .locator(".auth-panel[role='status']")
        .getByRole("heading", { name: "Update Mogplex to sign in" })
    ).toBeVisible();
    await expect(
      page.getByText("mogplex --update", { exact: true })
    ).toBeVisible();

    await page.goto("/slack/connections?request=invalid");
    await expect(
      page
        .locator(".auth-panel[role='alert']")
        .getByRole("heading", { name: "Connection request unavailable" })
    ).toBeVisible();
  });

  test("an unknown path lands on the notice template with the path and two ways out", async ({
    page,
  }) => {
    // Signed out, a non-public unknown path redirects to /login and the
    // marketing subtrees keep their own 404 (below); this is what a signed-in
    // person sees for a path that matches no route.
    await enableScopedE2EAuth(page);
    const path = scopedPath("this/path/does/not/exist");
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    const alert = page.locator(".auth-panel[role='alert']");
    await expect(
      alert.getByRole("heading", {
        level: 1,
        name: "This path is not in the foundry.",
      })
    ).toBeVisible();
    await expect(alert.getByText(`missing path · ${path}`)).toBeVisible();
    await expect(
      alert.getByRole("link", { name: "Return to Mogplex" })
    ).toBeVisible();
    await expect(alert.getByRole("link", { name: "Sign in" })).toBeVisible();
    expect(await width(alert)).toBe(400);
    await expect(page.locator(".mpx-landing")).toHaveCount(0);
  });

  test("an unknown path under a marketing subtree stays on the marketing site", async ({
    page,
  }) => {
    const response = await page.goto("/pricing/does-not-exist");
    expect(response?.status()).toBe(404);
    const landing = page.locator(".mpx-landing");
    await expect(
      landing.getByRole("heading", {
        level: 1,
        name: "This path is not in the foundry.",
      })
    ).toBeVisible();
    await expect(
      landing.getByText("missing path · /pricing/does-not-exist")
    ).toBeVisible();
    await expect(
      landing.getByRole("link", { name: "Return to Mogplex" })
    ).toBeVisible();
    await expect(page.locator(".auth-panel")).toHaveCount(0);
  });

  test("notFound() inside the shell keeps the shell and shows the kit empty state", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    // The shell streams, so the status is already sent when notFound() runs;
    // what matters is the boundary that renders.
    await page.goto(scopedPath("settings/no-such-section"));
    await expect(page.getByTestId("dashboard-shell")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "This path is not in the foundry.",
      })
    ).toBeVisible();
    // The action stays in the current scope; the sidebar has its own link.
    await expect(
      page
        .locator(".app-empty")
        .getByRole("link", { name: "Return to Mogplex" })
    ).toHaveAttribute("href", scopedPath("control"));
    await expect(page.locator(".auth-panel")).toHaveCount(0);
  });

  test("the create-team form keeps its labels and slug help inside the panel", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.route("**/api/teams/slug-check*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ available: true }),
      })
    );
    await page.route("**/api/github/installations", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "[]",
      })
    );
    await page.goto("/new/team");
    await expect(
      page.getByRole("heading", { level: 1, name: "Create a team" })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "← Back" })).toBeVisible();
    const name = page.getByLabel("Team name", { exact: true });
    const slug = page.getByLabel("URL slug", { exact: true });
    await expect(name).toBeVisible();
    expect(await px(page.locator(".auth-input-wrap").first(), "height")).toBe(
      40
    );
    await expect(page.locator(".auth-input-prefix")).toHaveText("mogplex.com/");
    await name.fill("Acme Research");
    await expect(slug).toHaveValue("acme-research");
    await expect(page.locator(".auth-help").first()).toBeVisible();
    const submit = page.getByRole("button", {
      name: "Create team",
      exact: true,
    });
    expect(await px(submit, "height")).toBe(40);
    expect(await width(submit)).toBe(400 - 64);
  });

  test("the GitHub account picker shows the glyph, the login and a dimmed scope", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.route("**/api/github/installations", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            installation_id: 11,
            account_login: "dana",
            account_type: "User",
            target_type: "User",
            scope_label: "Personal",
          },
          {
            installation_id: 12,
            account_login: "acme",
            account_type: "Organization",
            target_type: "Organization",
            scope_label: "Organization",
          },
        ]),
      })
    );
    await page.goto("/new/team");
    const attach = page.getByLabel("Attach a GitHub installation");
    if (!(await attach.isChecked())) await attach.check();
    const picker = page.locator(".auth-picker");
    // The org is preselected; the scope is dimmed below the login.
    await expect(picker.locator(".auth-picker-value")).toHaveText(
      "acme (Organization)"
    );
    await expect(picker.locator(".auth-picker-value svg")).toBeVisible();
    expect(await px(picker, "height")).toBe(40);
    const colors = await picker.evaluate((el) => [
      getComputedStyle(el.querySelector(".auth-picker-text")!).color,
      getComputedStyle(el.querySelector(".auth-picker-scope")!).color,
    ]);
    expect(colors[0]).not.toBe(colors[1]);
    // The native list keeps readable option text: only the closed select is hidden.
    const optionColor = await picker
      .locator("option")
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    expect(optionColor).not.toBe("rgba(0, 0, 0, 0)");
    await page
      .getByRole("combobox", { name: "GitHub installation" })
      .selectOption("11");
    await expect(picker.locator(".auth-picker-value")).toHaveText(
      "dana (Personal)"
    );
  });

  test("checkout confirms the plan with interval choices in the panel", async ({
    page,
  }) => {
    await enableScopedE2EAuth(page);
    await page.goto("/checkout?plan=pro");
    await expect(page.getByTestId("checkout-confirm")).toBeVisible();
    await expect(page.getByRole("radio", { name: /Monthly/ })).toBeChecked();
    await page.getByRole("radio", { name: /Annual/ }).check();
    await expect(page.getByRole("radio", { name: /Annual/ })).toBeChecked();
    expect(await px(page.getByTestId("checkout-continue"), "height")).toBe(40);
    await expect(
      page.getByText("Payments run on Stripe. Mogplex never sees your card.")
    ).toBeVisible();
  });
});

test.describe("auth shell on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the panel fills the width at 24px padding and the header keeps only brand and actions", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByTestId("signin-form")).toBeVisible();
    const header = page.locator(".auth-nav");
    await expect(header.getByRole("navigation", { name: "Main" })).toBeHidden();
    await expect(header.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Sign up" })).toBeVisible();
    expect(await width(panel(page))).toBe(390 - 32);
    expect(await px(panel(page), "padding-left")).toBe(24);
    const box = await panel(page).boundingBox();
    expect(box!.y).toBe(64 + 24);
    expect(await px(page.getByTestId("auth-social-github"), "height")).toBe(40);
    expect(await width(page.getByTestId("auth-social-github"))).toBe(
      390 - 32 - 48
    );
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });

  test("CLI commands wrap inside the panel instead of clipping", async ({
    page,
  }) => {
    await page.goto("/cli-auth");
    const blocks = page.locator(".auth-codeblock");
    await expect(blocks).toHaveCount(2);
    for (const block of await blocks.all()) {
      const clipped = await block.evaluate(
        (el) => el.scrollWidth > el.clientWidth
      );
      expect(clipped).toBe(false);
      await expect(block).toHaveCSS("font-variant-ligatures", "none");
    }
  });

  test("a notice sits at the top of the phone frame", async ({ page }) => {
    await page.goto("/auth/error?code=expired");
    const alert = page.locator(".auth-panel[role='alert']");
    const box = await alert.boundingBox();
    expect(box!.y).toBe(64 + 24);
    expect(box!.width).toBe(390 - 32);
  });
});
