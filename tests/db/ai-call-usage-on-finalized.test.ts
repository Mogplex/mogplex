import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPostgrestShim } from "@/lib/db/postgrest-shim";
import { recordUsageOnFinalizedAiCall } from "@/lib/interactive-runs";
import { supabaseAdmin } from "@/lib/supabase/admin";

const usage = {
  input_tokens: 120,
  output_tokens: 30,
  cache_read_input_tokens: 80,
  cache_creation_input_tokens: 0,
  reasoning_tokens: 5,
  gateway_generation_id: "gen_1",
  gateway_generation_ids: ["gen_1", "gen_2"],
  tool_calls_count: 4,
};

describe("recordUsageOnFinalizedAiCall", () => {
  let pg: PGlite;
  let previousFrom: PropertyDescriptor | undefined;

  beforeEach(async () => {
    pg = await PGlite.create();
    previousFrom = Object.getOwnPropertyDescriptor(supabaseAdmin, "from");
    await pg.exec(`
      create table ai_calls (
        id text primary key, status text, input_tokens integer,
        output_tokens integer, cache_read_input_tokens integer,
        cache_creation_input_tokens integer, reasoning_tokens integer,
        gateway_generation_id text, gateway_generation_ids text[],
        tool_calls_count integer
      );
      insert into ai_calls (id, status) values
        ('cancelled', 'cancelled'), ('failed', 'failed'),
        ('streaming', 'streaming'), ('success', 'success');
    `);
    const db = createPostgrestShim({
      query: async (sql, values) => {
        const result = await pg.query(sql, values);
        return { rows: result.rows as Record<string, unknown>[] };
      },
    });
    Object.defineProperty(supabaseAdmin, "from", {
      configurable: true,
      value: db.from.bind(db),
    });
  });

  afterEach(async () => {
    if (previousFrom)
      Object.defineProperty(supabaseAdmin, "from", previousFrom);
    else Reflect.deleteProperty(supabaseAdmin, "from");
    await pg.close();
  });

  it.each(["cancelled", "failed"])(
    "should record the worker's usage when another path already finalized the call as %s",
    async (id) => {
      const row = await recordUsageOnFinalizedAiCall(id, usage);

      expect(row?.status).toBe(id);
      expect(row?.gateway_generation_ids).toEqual(["gen_1", "gen_2"]);
      expect(row?.input_tokens).toBe(120);
      expect(row?.tool_calls_count).toBe(4);
    }
  );

  it.each(["streaming", "success"])(
    "should leave the call untouched when it is %s",
    async (id) => {
      const row = await recordUsageOnFinalizedAiCall(id, usage);

      expect(row).toBeNull();
      const stored = await pg.query(
        "select input_tokens, gateway_generation_ids from ai_calls where id = $1",
        [id]
      );
      expect(stored.rows).toEqual([
        { input_tokens: null, gateway_generation_ids: null },
      ]);
    }
  );
});
