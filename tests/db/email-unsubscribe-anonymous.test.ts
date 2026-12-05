// Unsubscribe links are followed by recipients with no Mogplex session and by
// mail providers sending the RFC 8058 one-click POST with no cookies. These
// cases build the URLs exactly as outgoing email does, pass the anonymous
// request through the real proxy, then run the handler against real
// migrations, so a login redirect or a session check anywhere on the path
// fails them.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/unsubscribe/route";
import { unsubscribeAction } from "@/app/unsubscribe/actions";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import {
  oneClickUnsubscribePostUrl,
  unsubscribeUrl,
} from "@/lib/email/unsubscribe";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { proxy } from "@/proxy";

const recipient = "Recipient@Example.com";
let db: PGlite;
let previousFrom: PropertyDescriptor | undefined;

beforeAll(async () => {
  db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: SHIM_TYPE_PARSERS,
  });
  expect(
    (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
  ).toBe(true);
  const shim = createPostgrestShim({
    query: async (sql, values) => ({
      rows: (await db.query<Record<string, unknown>>(sql, values ?? [])).rows,
    }),
  });
  previousFrom = Object.getOwnPropertyDescriptor(supabaseAdmin, "from");
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: shim.from.bind(shim),
  });
}, 120_000);

afterAll(async () => {
  if (previousFrom) Object.defineProperty(supabaseAdmin, "from", previousFrom);
  else Reflect.deleteProperty(supabaseAdmin, "from");
  // Optional: a failed beforeAll leaves db unset, and its error should show.
  await db?.close();
});

beforeEach(async () => {
  await db.query("delete from email_unsubscribes");
});

async function suppressedRows() {
  return (
    await db.query<{ email: string; source: string }>(
      "select email, source from email_unsubscribes order by email"
    )
  ).rows;
}

function oneClickPost(url: string) {
  // What Gmail and Yahoo send: a bare form POST, no cookies, no CSRF token.
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
  });
}

async function expectProxyPassesThrough(request: NextRequest) {
  const gate = await proxy(request);
  expect(gate.headers.get("location")).toBeNull();
  expect(gate.headers.get("x-middleware-next")).toBe("1");
}

describe("anonymous one-click unsubscribe", () => {
  it("should suppress the recipient when a cookieless provider POSTs the signed link", async () => {
    const url = oneClickUnsubscribePostUrl(recipient);
    await expectProxyPassesThrough(oneClickPost(url));

    const response = await POST(oneClickPost(url));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    await expect(response.json()).resolves.toEqual({ ok: true });
    await expect(suppressedRows()).resolves.toEqual([
      { email: "recipient@example.com", source: "one_click" },
    ]);
  });

  it("should stay idempotent when the provider repeats the POST", async () => {
    const url = oneClickUnsubscribePostUrl(recipient);

    expect((await POST(oneClickPost(url))).status).toBe(200);
    expect((await POST(oneClickPost(url))).status).toBe(200);

    await expect(suppressedRows()).resolves.toHaveLength(1);
  });

  it("should reject a forged or missing signature with a generic 400 and write nothing", async () => {
    const signed = new URL(oneClickUnsubscribePostUrl(recipient));
    const forged = new URL(signed);
    forged.searchParams.set("email", "someone-else@example.com");
    const invalidUrls = [
      forged.toString(),
      `${signed.origin}/api/unsubscribe?token=invalid`,
      `${signed.origin}/api/unsubscribe?email=recipient%40example.com&t=${"0".repeat(64)}`,
    ];

    for (const url of invalidUrls) {
      await expectProxyPassesThrough(oneClickPost(url));
      const response = await POST(oneClickPost(url));
      expect(response.status).toBe(400);
      expect(response.headers.get("location")).toBeNull();
      // Same body for every failure: nothing tells a caller whether the
      // address exists or was ever mailed.
      await expect(response.json()).resolves.toEqual({
        error: "invalid_token",
      });
    }
    await expect(suppressedRows()).resolves.toEqual([]);
  });

  it("should answer 503 so the provider retries when the suppression write fails", async () => {
    // Validly signed, but the table's email-shape constraint refuses it,
    // which exercises the real storage-failure path.
    const url = oneClickUnsubscribePostUrl("not-an-address");

    const response = await POST(oneClickPost(url));

    expect(
      response.status,
      "the email_unsubscribes email-shape CHECK must reject not-an-address"
    ).toBe(503);
    await expect(suppressedRows()).resolves.toEqual([]);
  });

  it("should send a GET to the confirmation page without unsubscribing", async () => {
    const url = oneClickUnsubscribePostUrl(recipient);
    await expectProxyPassesThrough(new NextRequest(url));

    const response = await GET(new Request(url));

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/unsubscribe");
    expect(location.search).toBe(new URL(url).search);
    await expect(suppressedRows()).resolves.toEqual([]);
  });
});

describe("anonymous landing-page unsubscribe", () => {
  it("should let an anonymous visitor open the emailed link and confirm", async () => {
    const link = new URL(unsubscribeUrl(recipient));
    await expectProxyPassesThrough(new NextRequest(link));
    // The confirm button posts a server action back to the same path.
    await expectProxyPassesThrough(
      new NextRequest(link, { method: "POST", headers: { "next-action": "x" } })
    );
    const form = new FormData();
    form.set("email", link.searchParams.get("email") ?? "");
    form.set("t", link.searchParams.get("t") ?? "");

    await expect(unsubscribeAction(form)).resolves.toEqual({
      ok: true,
      email: "recipient@example.com",
    });
    await expect(suppressedRows()).resolves.toEqual([
      { email: "recipient@example.com", source: "landing_page" },
    ]);
  });

  it("should refuse a tampered landing-page token without writing", async () => {
    const form = new FormData();
    form.set("email", "recipient@example.com");
    form.set("t", "invalid");

    await expect(unsubscribeAction(form)).resolves.toEqual({
      ok: false,
      reason: "invalid_token",
    });
    await expect(suppressedRows()).resolves.toEqual([]);
  });
});
