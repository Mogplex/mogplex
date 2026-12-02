import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import { REPO_SELECT_WITH_WORKSPACE } from "@/lib/repos";
import { storeResolvedIcon } from "@/lib/projects/icon-store";
import { PROJECT_ACCENT_COLORS } from "@/lib/projects/identity";
import type { ProductResourceScope } from "@/lib/team-resource-scope";

const owner = "00000000-0000-4000-8000-0000000000a1";
const repo = "00000000-0000-4000-8000-0000000000a2";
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
  await db.exec(`
    insert into profiles(id) values ('${owner}');
    insert into workspaces(id,user_id,owner_user_id,name) values ('${repo}','${owner}','${owner}','Widgets');
  `);
  client = createPostgrestShim({
    query: async (sql, values) => {
      const result = await db.query(sql, values ?? []);
      return { rows: result.rows as Record<string, unknown>[] };
    },
  }) as unknown as SupabaseClient;
}, 60_000);

beforeEach(async () => {
  await db.exec(`
    delete from repos;
    insert into repos(id,user_id,owner_user_id,workspace_id,full_name,owner,name)
      values ('${repo}','${owner}','${owner}','${repo}','acme/widgets','acme','widgets');
  `);
});

afterAll(async () => {
  await db.close();
});

it("should store no accent colour or icon for an existing repo", async () => {
  const { data, error } = await client
    .from("repos")
    .select(REPO_SELECT_WITH_WORKSPACE)
    .eq("id", repo)
    .single();
  expect(error).toBeNull();
  expect(data).toMatchObject({ accent_color: null, icon_url: null });
});

it("should save and read back the accent colour and icon through the repos route path", async () => {
  const { data, error } = await client
    .from("repos")
    .update({
      accent_color: "teal",
      icon_url: "https://github.com/acme.png",
    })
    .eq("id", repo)
    .select(REPO_SELECT_WITH_WORKSPACE)
    .single();
  expect(error).toBeNull();
  expect(data).toMatchObject({
    accent_color: "teal",
    icon_url: "https://github.com/acme.png",
  });

  await client
    .from("repos")
    .update({ accent_color: "#a1b2c3", icon_url: null })
    .eq("id", repo);
  const {
    rows: [row],
  } = await db.query<{ accent_color: string; icon_url: string | null }>(
    "select accent_color, icon_url from repos where id = $1",
    [repo]
  );
  expect(row).toEqual({ accent_color: "#a1b2c3", icon_url: null });
});

it("should accept every colour the app offers, so the palette and the constraint cannot drift", async () => {
  for (const color of PROJECT_ACCENT_COLORS) {
    await db.query("update repos set accent_color = $2 where id = $1", [
      repo,
      color,
    ]);
  }
  const {
    rows: [row],
  } = await db.query<{ accent_color: string }>(
    "select accent_color from repos where id = $1",
    [repo]
  );
  expect(row.accent_color).toBe(PROJECT_ACCENT_COLORS.at(-1));
});

it("should reject an accent colour outside the palette and hex form", async () => {
  await expect(
    db.query("update repos set accent_color = 'red; x' where id = $1", [repo])
  ).rejects.toThrow(/repos_accent_color_check/);
});

it("should reject an icon URL that is not https", async () => {
  for (const icon of [
    // eslint-disable-next-line sonarjs/no-clear-text-protocols -- rejection-path fixture
    "http://acme.dev/i.png",
    // eslint-disable-next-line no-script-url -- rejection-path fixture
    "javascript:alert(1)",
  ]) {
    await expect(
      db.query("update repos set icon_url = $2 where id = $1", [repo, icon])
    ).rejects.toThrow(/repos_icon_url_check/);
  }
});

const personal: ProductResourceScope = {
  kind: "personal",
  userId: owner,
  productTeamId: null,
};
const ICON = "https://acme.dev/icon.svg";

async function storedIcon() {
  const {
    rows: [row],
  } = await db.query<{ icon_url: string | null; icon_cleared: boolean }>(
    "select icon_url, icon_cleared from repos where id = $1",
    [repo]
  );
  return row;
}

it("should default existing repos to not cleared, so their favicon resolves", async () => {
  expect(await storedIcon()).toEqual({ icon_url: null, icon_cleared: false });
});

it("should store a resolved favicon for a repo with no icon", async () => {
  const result = await storeResolvedIcon(client, repo, personal, ICON);

  expect(result).toEqual({ icon_url: ICON, icon_cleared: false });
  expect(await storedIcon()).toEqual({ icon_url: ICON, icon_cleared: false });
});

it("should never overwrite a cleared icon with a resolved favicon", async () => {
  await db.query("update repos set icon_cleared = true where id = $1", [repo]);

  const result = await storeResolvedIcon(client, repo, personal, ICON);

  expect(result).toEqual({ icon_url: null, icon_cleared: true });
  expect(await storedIcon()).toEqual({ icon_url: null, icon_cleared: true });
});

it("should keep an icon the operator chose over a late favicon", async () => {
  const chosen = "https://github.com/acme.png";
  await db.query("update repos set icon_url = $2 where id = $1", [
    repo,
    chosen,
  ]);

  const result = await storeResolvedIcon(client, repo, personal, ICON);

  expect(result).toEqual({ icon_url: chosen, icon_cleared: false });
});

it("should not store a favicon on a repo outside the caller's scope", async () => {
  const stranger: ProductResourceScope = {
    kind: "personal",
    userId: "00000000-0000-4000-8000-0000000000ff",
    productTeamId: null,
  };

  expect(await storeResolvedIcon(client, repo, stranger, ICON)).toBeNull();
  expect(await storedIcon()).toEqual({ icon_url: null, icon_cleared: false });
});
