import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  parseSelect,
  type PostgrestShim,
  type Queryable,
} from "@/lib/db/postgrest-shim";
import { getFunctionShape } from "@/lib/db/postgrest-shim/rpc";
import {
  createPostgrestTestDb,
  type TestIds,
  USER_A,
  USER_B,
} from "./helpers/postgrest-shim-fixtures";

const UNKNOWN_USER = "00000000-0000-4000-8000-0000000000ff";

let pglite: PGlite;
let db: PostgrestShim;
let ids: TestIds;
let queryable: Queryable;

beforeAll(async () => {
  const setup = await createPostgrestTestDb();
  pglite = setup.pglite;
  db = setup.db;
  ids = setup.ids;
  queryable = setup.queryable;
});

afterAll(async () => {
  await pglite.close();
});

describe("rpc", () => {
  it("returns scalar text and jsonb values directly", async () => {
    const scalar = await db.rpc("get_answer", { question: "why" });
    expect(scalar.error).toBeNull();
    expect(scalar.data).toBe("answer:why");

    const snapshot = await db.rpc("stats_snapshot");
    expect(snapshot.data).toEqual({ calls: 3 });
  });

  it("returns setof scalar as a bare array and setof table as rows", async () => {
    const names = await db.rpc("list_repo_names", { p_user: USER_A });
    expect(names.data).toEqual(["alpha", "beta"]);

    const summaries = await db.rpc("repo_summaries", { p_user: USER_A });
    // Seeded values: the pre-split combined file asserted 6 only because the
    // writes battery had already updated alpha before rpc ran.
    expect(summaries.data).toEqual([
      { name: "alpha", stars: 5 },
      { name: "beta", stars: 11 },
    ]);
  });

  it("returns null for void functions and passes jsonb args", async () => {
    const voidResult = await db.rpc("touch_nothing");
    expect(voidResult.error).toBeNull();
    expect(voidResult.data).toBeNull();

    const merged = await db.rpc("merge_meta", {
      p_repo: ids.repoAlpha,
      p_meta: { merged: true },
    });
    expect(merged.error).toBeNull();
    expect(merged.data).toMatchObject({ tier: "gold", merged: true });
  });

  it("maps JSON inputs correctly when OUT parameters precede them", async () => {
    const payload = [{ slug: "update-default-model" }];

    const shape = await getFunctionShape(
      queryable,
      new Map(),
      "echo_jsonb_after_out",
      ["p_prefix", "p_payload"]
    );
    expect(shape.argumentTypes).toEqual({
      p_prefix: "text",
      p_payload: "jsonb",
    });

    const echoed = await db.rpc("echo_jsonb_after_out", {
      p_prefix: "accepted",
      p_payload: payload,
    });

    expect(echoed.error).toBeNull();
    expect(echoed.data).toEqual({
      p_ignored: "accepted",
      p_value: payload,
    });
  });

  it("serializes arrays for json parameters and jsonb domains", async () => {
    const payload = [{ slug: "update-default-model" }];

    const json = await db.rpc("echo_json", { p_payload: payload });
    expect(json.error).toBeNull();
    expect(json.data).toEqual(payload);

    const domain = await db.rpc("echo_domain_payload", {
      p_payload: payload,
    });
    expect(domain.error).toBeNull();
    expect(domain.data).toEqual(payload);
  });

  it("preserves SQL null for jsonb parameters", async () => {
    const result = await db.rpc("jsonb_is_sql_null", { p_payload: null });

    expect(result.error).toBeNull();
    expect(result.data).toBe(true);
  });

  it("passes Date args as scalars, not jsonb, so timestamptz params resolve", async () => {
    const claimedAt = new Date("2026-08-03T12:34:56.789Z");
    const echoed = await db.rpc("echo_claimed_at", { p_claimed_at: claimedAt });
    expect(echoed.error).toBeNull();
    expect(typeof echoed.data).toBe("string");
    expect(new Date(echoed.data as string).getTime()).toBe(claimedAt.getTime());
  });

  it("selects and caches overloads by supplied argument names", async () => {
    const cache = new Map();
    const slugShape = await getFunctionShape(
      queryable,
      cache,
      "overloaded_payload",
      ["p_slug"]
    );
    expect(slugShape.argumentTypes).toEqual({
      p_slug: "text",
      p_limit: "integer",
    });

    const payloadShape = await getFunctionShape(
      queryable,
      cache,
      "overloaded_payload",
      ["p_payload"]
    );
    expect(payloadShape.argumentTypes).toEqual({ p_payload: "jsonb" });

    const defaulted = await db.rpc("overloaded_payload", { p_slug: "alpha" });
    expect(defaulted.error).toBeNull();
    expect(defaulted.data).toBe("alpha:10");

    const json = await db.rpc("overloaded_payload", {
      p_payload: { ready: true },
    });
    expect(json.error).toBeNull();
    expect(json.data).toBe('json:{"ready": true}');
  });

  it("rejects overloads with identical argument names and different types", async () => {
    const result = await db.rpc("ambiguous_payload", { p_value: "hello" });

    expect(result.data).toBeNull();
    expect(result.error?.message).toContain(
      'ambiguous function "ambiguous_payload"'
    );
  });

  // MOGPLEX-1Y: `.rpc(...).maybeSingle()` threw "maybeSingle is not a
  // function" on the Neon backend (team members/add, invite acceptance).
  it("should return one row when maybeSingle narrows a set-returning rpc", async () => {
    const one = await db
      .rpc("repo_summaries", { p_user: USER_B })
      .maybeSingle();
    expect(one.error).toBeNull();
    expect(one.data).toEqual({ name: "gamma", stars: 0 });

    const none = await db
      .rpc("repo_summaries", { p_user: UNKNOWN_USER })
      .maybeSingle();
    expect(none.error).toBeNull();
    expect(none.data).toBeNull();
  });

  it("should report PGRST116 when single or maybeSingle gets the wrong row count", async () => {
    const many = await db
      .rpc("repo_summaries", { p_user: USER_A })
      .maybeSingle();
    expect(many.data).toBeNull();
    expect(many.error?.code).toBe("PGRST116");

    const missing = await db
      .rpc("repo_summaries", { p_user: UNKNOWN_USER })
      .single();
    expect(missing.data).toBeNull();
    expect(missing.error?.code).toBe("PGRST116");

    const exact = await db.rpc("repo_summaries", { p_user: USER_B }).single();
    expect(exact.error).toBeNull();
    expect(exact.data).toEqual({ name: "gamma", stars: 0 });

    // A setof-scalar function narrows to the bare value.
    const name = await db.rpc("list_repo_names", { p_user: USER_B }).single();
    expect(name.error).toBeNull();
    expect(name.data).toBe("gamma");
    const names = await db
      .rpc("list_repo_names", { p_user: USER_A })
      .maybeSingle();
    expect(names.error?.code).toBe("PGRST116");
  });

  it("should pass scalar results and rpc errors through single unchanged", async () => {
    const scalar = await db.rpc("get_answer", { question: "why" }).single();
    expect(scalar.error).toBeNull();
    expect(scalar.data).toBe("answer:why");

    // A non-set function returns one value even when that value is an array.
    const payload = [{ slug: "first" }, { slug: "second" }];
    const array = await db.rpc("echo_json", { p_payload: payload }).single();
    expect(array.error).toBeNull();
    expect(array.data).toEqual(payload);

    const failed = await db.rpc("raise_no_data").maybeSingle();
    expect(failed.error?.code).toBe("P0002");
  });

  it("surfaces raised errcodes on error.code", async () => {
    const { error } = await db.rpc("raise_no_data");
    expect(error?.code).toBe("P0002");
    expect(error?.message).toContain("row missing");
  });

  it("errors cleanly on unknown functions", async () => {
    const { error } = await db.rpc("does_not_exist");
    expect(error?.code).toBe("PGRST202");
    expect(error?.message).toContain("Keep this tab open");
  });
});

describe("storage + auth shims", () => {
  it("removes only the requested paths in the selected bucket", async () => {
    const bucket = db.storage.from("team-icons");
    await bucket.upload("team-a/old.png", Buffer.from("old"));
    await bucket.upload("team-a/new.png", Buffer.from("new"));
    await db.storage
      .from("other-icons")
      .upload("team-a/old.png", Buffer.from("other"));
    const result = await bucket.remove(["team-a/old.png", "missing.png"]);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([{ name: "team-a/old.png" }]);
    expect((await bucket.list()).data?.map((row) => row.name)).toEqual([
      "team-a/new.png",
    ]);
    expect((await db.storage.from("other-icons").list()).data).toHaveLength(1);
    expect(await bucket.remove([])).toEqual({ data: [], error: null });
    expect(await bucket.remove(["team-a/old.png"])).toEqual({
      data: [],
      error: null,
    });
  });

  it("uploads with upsert, lists with pagination options, and builds public URLs", async () => {
    const bucket = db.storage.from("provider-icons");
    const uploaded = await bucket.upload(
      "openai.png",
      Buffer.from("png-bytes"),
      {
        contentType: "image/png",
        upsert: true,
      }
    );
    expect(uploaded.error).toBeNull();
    expect(uploaded.data).toEqual({ path: "openai.png" });

    const listed = await bucket.list("", {
      limit: 10,
      offset: 0,
      sortBy: { column: "name", order: "asc" },
    });
    expect(listed.error).toBeNull();
    expect(listed.data?.map((f) => f.name)).toContain("openai.png");

    expect(bucket.getPublicUrl("openai.png").data.publicUrl).toBe(
      "/storage/v1/object/public/provider-icons/openai.png"
    );
  });

  it("auth.admin.getUserById reads the better-auth user table", async () => {
    const found = await db.auth.admin.getUserById(ids.profileAda);
    expect(found.error).toBeNull();
    expect(found.data.user).toMatchObject({
      id: ids.profileAda,
      email: "ada@example.test",
      user_metadata: { name: "Ada", avatar_url: null },
    });

    const missing = await db.auth.admin.getUserById(
      "00000000-0000-4000-8000-0000000000ff"
    );
    expect(missing.data.user).toBeNull();
    expect(missing.error?.message).toBe("User not found");
  });
});

describe("select parser", () => {
  it("parses nested embeds with aliases and !inner", () => {
    expect(parseSelect("*, assignments(*, agents(*), repos(*))")).toEqual({
      fields: ["*"],
      embeds: [
        {
          alias: "assignments",
          table: "assignments",
          inner: false,
          fkHint: null,
          select: {
            fields: ["*"],
            embeds: [
              {
                alias: "agents",
                table: "agents",
                inner: false,
                fkHint: null,
                select: { fields: ["*"], embeds: [] },
              },
              {
                alias: "repos",
                table: "repos",
                inner: false,
                fkHint: null,
                select: { fields: ["*"], embeds: [] },
              },
            ],
          },
        },
      ],
    });

    expect(parseSelect("role, team:teams(id, slug)")).toEqual({
      fields: ["role"],
      embeds: [
        {
          alias: "team",
          table: "teams",
          inner: false,
          fkHint: null,
          select: { fields: ["id", "slug"], embeds: [] },
        },
      ],
    });

    expect(
      parseSelect(
        "id, published_version:flow_versions!flows_published_version_id_fkey(id, graph)"
      ).embeds[0]
    ).toMatchObject({
      alias: "published_version",
      table: "flow_versions",
      inner: false,
      fkHint: "flows_published_version_id_fkey",
    });

    expect(parseSelect("id, repos!inner(user_id)").embeds[0]).toMatchObject({
      alias: "repos",
      table: "repos",
      inner: true,
    });
  });
});
