import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_NEW_AGENT_MODEL_ID } from "@/lib/agents/model-options";
import {
  createResolveEnabledModelId,
  resolveEnabledModelId,
  selectEnabledModelId,
} from "@/lib/models/enabled-model-gate";
import { enabledModelSettingsCache } from "@/lib/models/enabled-model-settings-cache";
import {
  isModelNotEnabledError,
  ModelNotEnabledError,
} from "@/lib/models/model-not-enabled";
import { supabaseAdmin } from "@/lib/supabase/admin";

type CatalogRow = {
  id: string;
  provider: string;
  name: string;
  is_available: boolean;
  is_hidden?: boolean;
  created_at?: string | null;
};
type Fixture = {
  catalog: CatalogRow[];
  preferences?: Array<{ model_id: string; is_enabled: boolean }>;
  profile?: {
    auto_enable_new_models?: boolean;
    models_seen_at?: string | null;
    default_model?: string | null;
    surface_models?: Record<string, string>;
  };
};

const originalFrom = Object.getOwnPropertyDescriptor(supabaseAdmin, "from");
afterEach(() => {
  // Every case below reads its own fixture for the same user.
  enabledModelSettingsCache.clear();
  if (originalFrom) Object.defineProperty(supabaseAdmin, "from", originalFrom);
  else Reflect.deleteProperty(supabaseAdmin, "from");
});

/** The three reads the model settings loader makes, at the DB boundary. */
function database(fixture: Fixture) {
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: (table: string) => {
      const data =
        table === "ai_models"
          ? fixture.catalog
          : table === "user_model_preferences"
            ? (fixture.preferences ?? [])
            : table === "profiles"
              ? { auto_enable_new_models: true, ...fixture.profile }
              : null;
      if (data === null) throw new Error(`Unexpected read: ${table}`);
      const result = Promise.resolve({ data, error: null });
      const query = {
        select: () => query,
        eq: () => query,
        single: () => result,
        then: result.then.bind(result),
      };
      return query;
    },
  });
}

function row(id: string, overrides: Partial<CatalogRow> = {}): CatalogRow {
  const [provider = id, name = id] = id.split("/");
  return { id, provider, name, is_available: true, ...overrides };
}

async function rejection(promise: Promise<unknown>) {
  let error: unknown = null;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  expect(isModelNotEnabledError(error)).toBe(true);
  return error as ModelNotEnabledError;
}

describe("enabled-model gate for interactive surfaces", () => {
  it("should run a requested model when the user has it enabled", async () => {
    database({ catalog: [row("openai/gpt-5.2"), row("anthropic/claude")] });

    await expect(
      resolveEnabledModelId("user-1", "openai/gpt-5.2", "control")
    ).resolves.toBe("openai/gpt-5.2");
  });

  it("should reject a requested model the user turned off, naming it and the fix", async () => {
    database({
      catalog: [row("openai/gpt-5.2"), row("anthropic/claude")],
      preferences: [{ model_id: "openai/gpt-5.2", is_enabled: false }],
    });

    const error = await rejection(
      resolveEnabledModelId("user-1", "openai/gpt-5.2", "chat")
    );
    expect(error).toBeInstanceOf(ModelNotEnabledError);
    expect(error.modelId).toBe("openai/gpt-5.2");
    expect(error.message).toBe(
      "openai/gpt-5.2 is not enabled in your models. Enable it in Models → Catalog, or pick another model."
    );
  });

  it("should reject hidden, unknown, and new-while-auto-enable-off models", async () => {
    database({
      catalog: [
        row("openai/gpt-5.2"),
        row("openai/hidden", { is_hidden: true }),
        row("openai/brand-new", { created_at: "2026-12-01T00:00:00.000Z" }),
      ],
      profile: {
        auto_enable_new_models: false,
        models_seen_at: "2026-11-01T00:00:00.000Z",
      },
    });

    for (const requested of [
      "openai/hidden",
      "openai/not-in-catalog",
      "openai/brand-new",
    ]) {
      const error = await rejection(
        resolveEnabledModelId("user-1", requested, "control")
      );
      expect(error.modelId).toBe(requested);
    }
  });

  it("should run the stored surface default when it is still enabled", async () => {
    database({
      catalog: [row("openai/gpt-5.2"), row("anthropic/claude")],
      profile: {
        default_model: "anthropic/claude",
        surface_models: { control: "openai/gpt-5.2" },
      },
    });

    await expect(
      resolveEnabledModelId("user-1", null, "control")
    ).resolves.toBe("openai/gpt-5.2");
    await expect(resolveEnabledModelId("user-1", "", "chat")).resolves.toBe(
      "anthropic/claude"
    );
  });

  it("should fall back to the platform default when the stored default is disabled", async () => {
    database({
      catalog: [row("openai/gpt-5.2"), row(DEFAULT_NEW_AGENT_MODEL_ID)],
      preferences: [{ model_id: "openai/gpt-5.2", is_enabled: false }],
      profile: { default_model: "openai/gpt-5.2" },
    });

    await expect(resolveEnabledModelId("user-1", null, "chat")).resolves.toBe(
      DEFAULT_NEW_AGENT_MODEL_ID
    );
  });

  it("should fall back to the first enabled model when neither default is enabled", async () => {
    database({
      catalog: [
        row("zeta/model"),
        row("alpha/model"),
        row("openai/gpt-5.2"),
        row(DEFAULT_NEW_AGENT_MODEL_ID),
      ],
      preferences: [
        { model_id: "openai/gpt-5.2", is_enabled: false },
        { model_id: DEFAULT_NEW_AGENT_MODEL_ID, is_enabled: false },
      ],
      profile: { default_model: "openai/gpt-5.2" },
    });

    await expect(
      resolveEnabledModelId("user-1", undefined, "control")
    ).resolves.toBe("alpha/model");
  });

  it("should reject a default-model turn when the user has no model enabled", async () => {
    database({
      catalog: [row("openai/gpt-5.2")],
      preferences: [{ model_id: "openai/gpt-5.2", is_enabled: false }],
    });

    const error = await rejection(
      resolveEnabledModelId("user-1", null, "chat")
    );
    expect(error.modelId).toBeNull();
    expect(error.message).toBe(
      "No models are enabled for your account. Enable one in Models → Catalog."
    );
  });

  it("should propagate a settings read failure instead of letting the request through", async () => {
    const resolve = createResolveEnabledModelId({
      loadSettings: async () => {
        throw new Error("Database unavailable");
      },
    });

    await expect(
      resolve("user-1", "openai/gpt-5.2", "control")
    ).rejects.toThrow("Database unavailable");
  });
});

describe("selectEnabledModelId", () => {
  it("should trim a requested id before checking it", () => {
    expect(
      selectEnabledModelId("  openai/gpt-5.2 ", {
        enabledModelIds: new Set(["openai/gpt-5.2"]),
        defaultModelId: null,
      })
    ).toBe("openai/gpt-5.2");
  });
});

describe("enabled-model gate over cached settings", () => {
  const enabled = (...ids: string[]) => ({
    enabledModelIds: new Set(ids),
    defaultModelId: ids[0] ?? null,
  });

  it("should reread before rejecting, so a model just turned on elsewhere runs", async () => {
    const loads: string[] = [];
    const resolve = createResolveEnabledModelId({
      loadSettings: async (_userId, _surface, options) => {
        loads.push(options?.fresh ? "fresh" : "cached");
        return options?.fresh
          ? enabled("anthropic/claude", "openai/gpt-5.2")
          : enabled("anthropic/claude");
      },
    });

    await expect(resolve("user-1", "openai/gpt-5.2", "control")).resolves.toBe(
      "openai/gpt-5.2"
    );
    expect(loads).toEqual(["cached", "fresh"]);
  });

  it("should reject when the fresh read agrees the model is off", async () => {
    const loads: string[] = [];
    const resolve = createResolveEnabledModelId({
      loadSettings: async (_userId, _surface, options) => {
        loads.push(options?.fresh ? "fresh" : "cached");
        return enabled("anthropic/claude");
      },
    });

    const error = await rejection(resolve("user-1", "openai/gpt-5.2", "chat"));
    expect(error.modelId).toBe("openai/gpt-5.2");
    expect(loads).toEqual(["cached", "fresh"]);
  });

  it("should reject without a second read when the settings were read for this request", async () => {
    const loads: string[] = [];
    const resolve = createResolveEnabledModelId({
      loadSettings: async (_userId, _surface, options) => {
        loads.push(options?.fresh ? "fresh" : "cached");
        return { ...enabled("anthropic/claude"), cached: false };
      },
    });

    await rejection(resolve("user-1", "openai/gpt-5.2", "control"));
    expect(loads).toEqual(["cached"]);
  });

  it("should not reread for a model the cached settings allow", async () => {
    const loads: string[] = [];
    const resolve = createResolveEnabledModelId({
      loadSettings: async (_userId, _surface, options) => {
        loads.push(options?.fresh ? "fresh" : "cached");
        return enabled("openai/gpt-5.2");
      },
    });

    await resolve("user-1", "openai/gpt-5.2", "control");
    expect(loads).toEqual(["cached"]);
  });

  it("should read the user's settings once for repeat requests by default", async () => {
    const reads: string[] = [];
    database({ catalog: [row("openai/gpt-5.2")] });
    const from = supabaseAdmin.from.bind(supabaseAdmin);
    Object.defineProperty(supabaseAdmin, "from", {
      configurable: true,
      value: (table: string) => {
        reads.push(table);
        return from(table);
      },
    });

    for (let i = 0; i < 3; i += 1)
      await resolveEnabledModelId("user-1", "openai/gpt-5.2", "control");

    expect(reads.filter((table) => table === "ai_models")).toHaveLength(1);
  });
});
