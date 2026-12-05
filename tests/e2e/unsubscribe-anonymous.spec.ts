// Email unsubscribe links must work for a signed-out recipient and for the
// cookieless RFC 8058 one-click POST that mail providers send. Before this
// spec, both routes bounced anonymous visitors to /login.
//
// The confirm-and-write cases need the real database; they self-skip when no
// Neon connection is resolvable, like the other real-database specs.
import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";
import { signUnsubscribeFixture } from "../support/email-unsubscribe-fixture";
import { resolveNeonDatabaseUrl } from "./helpers/neon";

const databaseUrl = resolveNeonDatabaseUrl();
const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

function signedQuery(email: string) {
  return new URLSearchParams({
    email,
    t: signUnsubscribeFixture(email),
  }).toString();
}

test.describe("anonymous unsubscribe", () => {
  test("should show the invalid-link state instead of the login page", async ({
    page,
  }) => {
    await page.goto(
      `/unsubscribe?email=nobody%40e2e.mogplex.test&t=${"0".repeat(64)}`
    );

    await expect(page).toHaveURL(/\/unsubscribe\?/);
    await expect(
      page.getByRole("heading", { name: "Unsubscribe" })
    ).toBeVisible();
    await expect(
      page.getByText("This unsubscribe link isn't valid.")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Confirm unsubscribe" })
    ).toHaveCount(0);
  });

  test("should show the confirmation for a signed link", async ({ page }) => {
    const email = `e2e-unsub-view-${suffix}@e2e.mogplex.test`;

    await page.goto(`/unsubscribe?${signedQuery(email)}`);

    await expect(page).toHaveURL(/\/unsubscribe\?/);
    await expect(
      page.getByText(`Unsubscribe ${email} from all Mogplex email?`)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Confirm unsubscribe" })
    ).toBeVisible();
  });

  test("should refuse a forged one-click POST with 400 and no redirect", async ({
    playwright,
    baseURL,
  }) => {
    const provider = await playwright.request.newContext({ baseURL });
    try {
      const response = await provider.post(
        "/api/unsubscribe?email=nobody%40e2e.mogplex.test&t=forged",
        {
          headers: { "content-type": "application/x-www-form-urlencoded" },
          data: "List-Unsubscribe=One-Click",
          maxRedirects: 0,
        }
      );

      expect(response.status()).toBe(400);
      expect(response.headers().location).toBeUndefined();
      expect(await response.json()).toEqual({ error: "invalid_token" });
    } finally {
      await provider.dispose();
    }
  });

  test.describe("against the real database", () => {
    test.skip(
      !databaseUrl,
      "DATABASE_URL / mogplex_DATABASE_URL not resolvable — skipping unsubscribe writes"
    );

    const confirmEmail = `e2e-unsub-confirm-${suffix}@e2e.mogplex.test`;
    const oneClickEmail = `e2e-unsub-oneclick-${suffix}@e2e.mogplex.test`;
    let pool: Pool;

    test.beforeAll(() => {
      pool = new Pool({ connectionString: databaseUrl, max: 1 });
    });

    test.afterAll(async () => {
      await pool.query(
        "delete from email_unsubscribes where email = any($1::text[])",
        [[confirmEmail, oneClickEmail]]
      );
      await pool.end();
    });

    test("should unsubscribe a signed-out visitor who confirms", async ({
      page,
    }) => {
      await page.goto(`/unsubscribe?${signedQuery(confirmEmail)}`);
      await page.getByRole("button", { name: "Confirm unsubscribe" }).click();

      await expect(
        page.getByText(`${confirmEmail} has been unsubscribed.`)
      ).toBeVisible();
      const { rows } = await pool.query(
        "select source from email_unsubscribes where email = $1",
        [confirmEmail]
      );
      expect(rows).toEqual([{ source: "landing_page" }]);
    });

    test("should accept a cookieless one-click POST with 200", async ({
      playwright,
      baseURL,
    }) => {
      const provider = await playwright.request.newContext({ baseURL });
      try {
        const response = await provider.post(
          `/api/unsubscribe?${signedQuery(oneClickEmail)}`,
          {
            headers: { "content-type": "application/x-www-form-urlencoded" },
            data: "List-Unsubscribe=One-Click",
            maxRedirects: 0,
          }
        );

        expect(response.status()).toBe(200);
        expect(await response.json()).toEqual({ ok: true });
      } finally {
        await provider.dispose();
      }
      const { rows } = await pool.query(
        "select source from email_unsubscribes where email = $1",
        [oneClickEmail]
      );
      expect(rows).toEqual([{ source: "one_click" }]);
    });
  });
});
