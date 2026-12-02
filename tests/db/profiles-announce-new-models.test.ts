import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";

// profiles.announce_new_models backs "Don't show again" on the new-models
// popup. It must default to showing the popup and be writable on its own,
// without moving the auto-enable flag or the arrivals cursor.

const user = "00000000-0000-4000-8000-0000000000a1";
let db: PGlite;
let client: SupabaseClient;

beforeAll(async () => {
  db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: Object.fromEntries(
      Object.entries(SHIM_TYPE_PARSERS).map(([oid, parse]) => [
        Number(oid),
        parse,
      ])
    ),
  });
  expect(
    (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
  ).toBe(true);
  await db.exec(
    `insert into profiles(id, models_seen_at) values ('${user}', '2026-06-01T00:00:00Z');`
  );
  client = createPostgrestShim({
    query: async (sql, values) => {
      const result = await db.query(sql, values ?? []);
      return { rows: result.rows as Record<string, unknown>[] };
    },
  }) as unknown as SupabaseClient;
}, 60_000);

afterAll(async () => {
  await db.close();
});

it("announces new models by default and keeps auto-enable on", async () => {
  const { data, error } = await client
    .from("profiles")
    .select("auto_enable_new_models, models_seen_at, announce_new_models")
    .eq("id", user)
    .single();

  expect(error).toBeNull();
  expect(data).toMatchObject({
    auto_enable_new_models: true,
    announce_new_models: true,
  });
});

it("turns the announcement off without touching auto-enable or the cursor", async () => {
  const before = await client
    .from("profiles")
    .select("auto_enable_new_models, models_seen_at")
    .eq("id", user)
    .single();

  const update = await client
    .from("profiles")
    .update({ announce_new_models: false })
    .eq("id", user);
  expect(update.error).toBeNull();

  const after = await client
    .from("profiles")
    .select("auto_enable_new_models, models_seen_at, announce_new_models")
    .eq("id", user)
    .single();
  expect(after.error).toBeNull();
  expect(after.data).toEqual({ ...before.data, announce_new_models: false });
});

it("rejects a null announcement flag", async () => {
  await expect(
    db.query("update profiles set announce_new_models = null where id = $1", [
      user,
    ])
  ).rejects.toThrow(/null value/);
});
