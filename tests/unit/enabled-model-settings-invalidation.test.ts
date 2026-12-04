import assert from "node:assert/strict";
import test from "node:test";
import {
  ENABLED,
  TOGGLED,
  withModelSettingsDatabase,
} from "./helpers/model-settings-database";

// Each settings write path must drop the user's cached enabled-model settings
// in this process, so the next chat or Control request reads fresh. The gate
// call after a write must make exactly one catalog read of its own.

async function gate() {
  const { resolveEnabledModelId } =
    await import("@/lib/models/enabled-model-gate");
  return resolveEnabledModelId;
}

/** Load both surfaces, then show that repeat requests are served cached. */
async function primeCache(catalogReads: () => number) {
  const resolve = await gate();
  await resolve("user-1", ENABLED, "control");
  await resolve("user-1", null, "chat");
  const before = catalogReads();
  await resolve("user-1", ENABLED, "control");
  await resolve("user-1", null, "chat");
  assert.equal(catalogReads() - before, 0, "repeat requests read nothing");
}

async function readsForNextRequest(
  catalogReads: () => number,
  requested: string | null = ENABLED,
  surface: "chat" | "control" = "control"
) {
  const resolve = await gate();
  const before = catalogReads();
  const model = await resolve("user-1", requested, surface);
  return { model, reads: catalogReads() - before };
}

const userOne = async () => "user-1";

test("turning a model off in Models → Catalog should apply on the next request", async () => {
  const { createModelsPatchHandler } = await import("@/app/api/models/route");
  const { isModelNotEnabledError } =
    await import("@/lib/models/model-not-enabled");
  await withModelSettingsDatabase(async ({ catalogReads }) => {
    const resolve = await gate();
    await resolve("user-1", TOGGLED, "control");
    await primeCache(catalogReads);

    const response = await createModelsPatchHandler({
      requireUserId: userOne,
    })(
      new Request("http://localhost/api/models", {
        method: "PATCH",
        body: JSON.stringify({ model_id: TOGGLED, is_enabled: false }),
      })
    );

    assert.equal(response.status, 200);
    await assert.rejects(
      resolve("user-1", TOGGLED, "control"),
      isModelNotEnabledError
    );
  });
});

test("the new-models settings should apply on the next request", async () => {
  const { defaultNewArrivalsDeps } =
    await import("@/app/api/models/new-arrivals/_lib/deps");
  const writes = [
    () => defaultNewArrivalsDeps.disableModelsForUser("user-1", [TOGGLED]),
    () =>
      defaultNewArrivalsDeps.advanceModelsSeenAt(
        "user-1",
        "2026-12-01T00:00:00.000Z"
      ),
    () => defaultNewArrivalsDeps.setAutoEnableNewModels("user-1", false),
  ];
  for (const write of writes) {
    await withModelSettingsDatabase(async ({ catalogReads }) => {
      await primeCache(catalogReads);
      assert.deepEqual(await write(), { error: null });
      assert.equal((await readsForNextRequest(catalogReads)).reads, 1);
    });
  }
});

test("saving a new default model should apply on the next request", async () => {
  const { applyModelDefaults } = await import("@/lib/models/settings-defaults");
  await withModelSettingsDatabase(
    async ({ catalogReads }) => {
      await primeCache(catalogReads);

      await applyModelDefaults({
        userId: "user-1",
        model: TOGGLED,
        surfaces: [],
        flowIds: [],
      });

      assert.deepEqual(await readsForNextRequest(catalogReads, null, "chat"), {
        model: TOGGLED,
        reads: 1,
      });
    },
    {
      rpc: {
        apply_model_defaults: { drafts_updated: 0, versions_published: 0 },
      },
    }
  );
});

test("saving a surface model should apply on the next request", async () => {
  const { createModelTargetsPatchHandler } =
    await import("@/app/api/settings/model-targets/route");
  await withModelSettingsDatabase(
    async ({ catalogReads, rows }) => {
      rows.profile.surface_models = { control: TOGGLED };
      await primeCache(catalogReads);

      const response = await createModelTargetsPatchHandler({
        requireUserId: userOne,
      })(
        new Request("http://localhost/api/settings/model-targets", {
          method: "PATCH",
          body: JSON.stringify({ surface: "control", model: null }),
        })
      );

      assert.equal(response.status, 200);
      assert.deepEqual(await readsForNextRequest(catalogReads, null), {
        model: ENABLED,
        reads: 1,
      });
    },
    { rpc: { set_surface_model: { surface: "control", model: null } } }
  );
});

test("saving the model chain should apply on the next request", async () => {
  const { createModelChainHandlers } =
    await import("@/app/api/settings/model-chain/route");
  await withModelSettingsDatabase(
    async ({ catalogReads }) => {
      await primeCache(catalogReads);

      const response = await createModelChainHandlers({
        requireUserId: userOne,
        listUsableModelIdsForScope: async () => [ENABLED, TOGGLED],
        resolveStoredUserDefaultModelId: async () => ENABLED,
      }).PATCH(
        new Request("http://localhost/api/settings/model-chain", {
          method: "PATCH",
          body: JSON.stringify({ primary: TOGGLED, fallbacks: [] }),
        })
      );

      assert.equal(response.status, 200);
      assert.deepEqual(await readsForNextRequest(catalogReads, null, "chat"), {
        model: TOGGLED,
        reads: 1,
      });
    },
    { rpc: { save_model_chain: null } }
  );
});

test("saving fallback models through the account chain should apply on the next request", async () => {
  const { saveFallbackModelPreference } =
    await import("@/lib/models/fallback-preferences");
  await withModelSettingsDatabase(
    async ({ catalogReads, calls }) => {
      await primeCache(catalogReads);

      await saveFallbackModelPreference("user-1", [TOGGLED]);

      assert.ok(calls.includes("rpc:save_model_chain"));
      assert.equal((await readsForNextRequest(catalogReads)).reads, 1);
    },
    {
      rpc: { save_model_chain: null, billing_balance: [] },
      tables: { provider_keys: [{ provider: "anthropic" }] },
    }
  );
});
