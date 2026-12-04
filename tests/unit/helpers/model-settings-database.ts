import type { UserModelPreferenceRow } from "@/lib/models/user-preferences";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

export const ENABLED = "anthropic/claude-sonnet-4.6";
export const TOGGLED = "openai/gpt-5.2";

export type ModelSettingsRows = {
  preferences: UserModelPreferenceRow[];
  profile: Record<string, unknown>;
};

type Result = { data: unknown; error: null };

/**
 * The database boundary for the model-settings reads and writes: the catalog,
 * the user's switches, and their profile row answer from `rows`; writes and
 * RPCs apply to `rows` where they change what the loader reads. Every call is
 * recorded so a test can count the gate's reads.
 */
export async function withModelSettingsDatabase(
  run: (state: {
    rows: ModelSettingsRows;
    calls: string[];
    catalogReads: () => number;
  }) => Promise<void>,
  options: {
    rpc?: Record<string, unknown>;
    tables?: Record<string, unknown>;
  } = {}
) {
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const { enabledModelSettingsCache } =
    await import("@/lib/models/enabled-model-settings-cache");
  enabledModelSettingsCache.clear();
  const originals = Object.fromEntries(
    ["from", "rpc"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(supabaseAdmin, key),
    ])
  );
  const rows: ModelSettingsRows = {
    preferences: [],
    profile: {
      auto_enable_new_models: true,
      models_seen_at: "2026-01-01T00:00:00.000Z",
      default_model: null,
      surface_models: {},
    },
  };
  const catalog = [
    { id: TOGGLED, provider: "openai", name: "GPT-5.2", is_available: true },
    { id: ENABLED, provider: "anthropic", name: "Claude", is_available: true },
  ];
  const calls: string[] = [];
  const read = (table: string): unknown => {
    if (table === "ai_models") return catalog;
    if (table === "user_model_preferences") return rows.preferences;
    if (table === "profiles") return rows.profile;
    return options.tables?.[table] ?? [];
  };
  const setPreferences = (value: unknown) => {
    for (const row of (Array.isArray(value)
      ? value
      : [value]) as UserModelPreferenceRow[]) {
      rows.preferences = [
        ...rows.preferences.filter((entry) => entry.model_id !== row.model_id),
        { model_id: row.model_id, is_enabled: row.is_enabled },
      ];
    }
  };
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: (table: string) => {
      let operation = "select";
      let result: Result = { data: read(table), error: null };
      const query: Record<string, unknown> = {};
      for (const method of ["select", "eq", "in", "lt", "order", "limit"])
        query[method] = () => query;
      query.upsert = (value: unknown) => {
        operation = "upsert";
        if (table === "user_model_preferences") setPreferences(value);
        result = { data: null, error: null };
        return query;
      };
      query.update = (value: Record<string, unknown>) => {
        operation = "update";
        if (table === "profiles") Object.assign(rows.profile, value);
        result = { data: null, error: null };
        return query;
      };
      query.insert = () => {
        operation = "insert";
        result = { data: null, error: null };
        return query;
      };
      query.single = () => {
        calls.push(`${operation}:${table}`);
        return Promise.resolve(result);
      };
      query.maybeSingle = query.single;
      // The fake never fails, so `then` only needs the fulfilment callback.
      query.then = (resolve: (value: Result) => unknown) => {
        calls.push(`${operation}:${table}`);
        return Promise.resolve(result).then(resolve);
      };
      return query;
    },
  });
  Object.defineProperty(supabaseAdmin, "rpc", {
    configurable: true,
    value: async (name: string, args: Record<string, unknown>) => {
      calls.push(`rpc:${name}`);
      if (name === "apply_model_defaults" || name === "save_model_chain")
        rows.profile.default_model = args.p_next_model ?? args.p_primary;
      if (name === "set_surface_model")
        rows.profile.surface_models = {
          [String(args.p_surface)]: args.p_model,
        };
      if (name in (options.rpc ?? {}))
        return { data: options.rpc?.[name], error: null };
      throw new Error(`Unexpected RPC: ${name}`);
    },
  });
  try {
    await run({
      rows,
      calls,
      catalogReads: () =>
        calls.filter((call) => call === "select:ai_models").length,
    });
  } finally {
    enabledModelSettingsCache.clear();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(supabaseAdmin, key, descriptor);
      else Reflect.deleteProperty(supabaseAdmin, key);
    }
  }
}
