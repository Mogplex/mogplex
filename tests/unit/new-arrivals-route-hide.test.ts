import assert from "node:assert/strict";
import test from "node:test";
import {
  loadRoute,
  seenAt,
  candidate,
  allowAllScopes,
} from "./helpers/new-arrivals-route-fixtures";

// "Don't show again" on the new-models popup. It must stop the popup for good
// while leaving auto-enable exactly as it was: new models keep arriving
// enabled, the user just is not told about them.

function hideRequest() {
  return new Request("https://example.com/api/models/new-arrivals", {
    method: "POST",
    body: JSON.stringify({ action: "hide" }),
  });
}

test("POST hide turns the announcement off and advances the cursor without touching auto-enable", async () => {
  const { createNewArrivalsPostHandler } = await loadRoute();
  let announceSet: boolean | null = null;
  let autoEnableTouched = false;
  let disableTouched = false;
  let advancedTo: string | null = null;

  const handler = createNewArrivalsPostHandler({
    requireUserId: async () => "user-1",
    loadProfileModelSettings: async () => ({
      data: { auto_enable_new_models: true, models_seen_at: seenAt },
      error: null,
    }),
    listCandidateModels: async () => ({
      data: [candidate("anthropic/new", "2026-06-15T00:00:00.000Z")],
      error: null,
    }),
    listUserPreferenceModelIds: async () => ({ data: [], error: null }),
    loadUserUsabilityScopes: allowAllScopes,
    setAnnounceNewModels: async (_userId, value) => {
      announceSet = value;
      return { error: null };
    },
    setAutoEnableNewModels: async () => {
      autoEnableTouched = true;
      return { error: null };
    },
    disableModelsForUser: async () => {
      disableTouched = true;
      return { error: null };
    },
    advanceModelsSeenAt: async (_userId, value) => {
      advancedTo = value;
      return { error: null };
    },
  });

  const res = await handler(hideRequest());

  assert.equal(res.status, 200);
  assert.equal(announceSet, false);
  assert.equal(advancedTo, "2026-06-15T00:00:00.000Z");
  assert.equal(autoEnableTouched, false, "auto-enable must stay as it was");
  assert.equal(disableTouched, false, "shown models must stay enabled");
});

test("POST hide fails without advancing the cursor when the preference write fails", async () => {
  const { createNewArrivalsPostHandler } = await loadRoute();
  let advanceCalled = false;

  const handler = createNewArrivalsPostHandler({
    requireUserId: async () => "user-1",
    loadProfileModelSettings: async () => ({
      data: { auto_enable_new_models: true, models_seen_at: seenAt },
      error: null,
    }),
    listCandidateModels: async () => ({
      data: [candidate("anthropic/new", "2026-06-15T00:00:00.000Z")],
      error: null,
    }),
    listUserPreferenceModelIds: async () => ({ data: [], error: null }),
    loadUserUsabilityScopes: allowAllScopes,
    setAnnounceNewModels: async () => ({ error: { message: "flag boom" } }),
    advanceModelsSeenAt: async () => {
      advanceCalled = true;
      return { error: null };
    },
  });

  const res = await handler(hideRequest());

  assert.equal(res.status, 500);
  assert.equal(advanceCalled, false);
});

test("GET returns no popup models once the announcement is off, and keeps auto-enable on", async () => {
  const { createNewArrivalsGetHandler } = await loadRoute();
  let advancedTo: string | null = null;
  let disableTouched = false;

  const handler = createNewArrivalsGetHandler({
    getUserId: async () => "user-1",
    loadProfileModelSettings: async () => ({
      data: {
        auto_enable_new_models: true,
        models_seen_at: seenAt,
        announce_new_models: false,
      },
      error: null,
    }),
    listCandidateModels: async () => ({
      data: [candidate("anthropic/new", "2026-06-15T00:00:00.000Z")],
      error: null,
    }),
    listUserPreferenceModelIds: async () => ({ data: [], error: null }),
    loadUserUsabilityScopes: allowAllScopes,
    disableModelsForUser: async () => {
      disableTouched = true;
      return { error: null };
    },
    advanceModelsSeenAt: async (_userId, value) => {
      advancedTo = value;
      return { error: null };
    },
  });

  const res = await handler();
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.deepEqual(body, { models: [], autoEnable: true, announce: false });
  assert.equal(disableTouched, false, "new models must stay enabled");
  // Silently acknowledged, so turning auto-enable off later does not reach
  // back and disable models the user has had enabled all along.
  assert.equal(advancedTo, "2026-06-15T00:00:00.000Z");
});

test("GET still pins new models off when auto-enable is off, whatever the announcement says", async () => {
  const { createNewArrivalsGetHandler } = await loadRoute();
  let disabled: string[] = [];

  const handler = createNewArrivalsGetHandler({
    getUserId: async () => "user-1",
    loadProfileModelSettings: async () => ({
      data: {
        auto_enable_new_models: false,
        models_seen_at: seenAt,
        announce_new_models: false,
      },
      error: null,
    }),
    listCandidateModels: async () => ({
      data: [candidate("anthropic/new", "2026-06-15T00:00:00.000Z")],
      error: null,
    }),
    listUserPreferenceModelIds: async () => ({ data: [], error: null }),
    disableModelsForUser: async (_userId, ids) => {
      disabled = ids;
      return { error: null };
    },
    advanceModelsSeenAt: async () => ({ error: null }),
  });

  const res = await handler();
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.deepEqual(body, { models: [], autoEnable: false, announce: false });
  assert.deepEqual(disabled, ["anthropic/new"]);
});

test("GET reports the announcement as on by default so Settings can show it", async () => {
  const { createNewArrivalsGetHandler } = await loadRoute();
  const handler = createNewArrivalsGetHandler({
    getUserId: async () => "user-1",
    loadProfileModelSettings: async () => ({
      data: { auto_enable_new_models: true, models_seen_at: seenAt },
      error: null,
    }),
    listCandidateModels: async () => ({ data: [], error: null }),
    listUserPreferenceModelIds: async () => ({ data: [], error: null }),
  });

  const body = await (await handler()).json();

  assert.deepEqual(body, { models: [], autoEnable: true, announce: true });
});

function patchRequest(body: unknown) {
  return new Request("https://example.com/api/models/new-arrivals", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

test("PATCH turns the announcement back on without touching auto-enable", async () => {
  const { createNewArrivalsPatchHandler } = await loadRoute();
  let announceSet: boolean | null = null;
  let autoEnableTouched = false;

  const handler = createNewArrivalsPatchHandler({
    requireUserId: async () => "user-1",
    setAnnounceNewModels: async (_userId, value) => {
      announceSet = value;
      return { error: null };
    },
    setAutoEnableNewModels: async () => {
      autoEnableTouched = true;
      return { error: null };
    },
  });

  const res = await handler(patchRequest({ announce: true }));

  assert.equal(res.status, 200);
  assert.equal(announceSet, true);
  assert.equal(autoEnableTouched, false);
});

test("PATCH reports a failed announcement write", async () => {
  const { createNewArrivalsPatchHandler } = await loadRoute();
  const handler = createNewArrivalsPatchHandler({
    requireUserId: async () => "user-1",
    setAnnounceNewModels: async () => ({ error: { message: "db down" } }),
  });

  const res = await handler(patchRequest({ announce: false }));

  assert.equal(res.status, 500);
});

test("PATCH rejects a non-boolean announce and a body with neither setting", async () => {
  const { createNewArrivalsPatchHandler } = await loadRoute();
  let written = false;
  const handler = createNewArrivalsPatchHandler({
    requireUserId: async () => "user-1",
    setAnnounceNewModels: async () => {
      written = true;
      return { error: null };
    },
  });

  assert.equal((await handler(patchRequest({ announce: "yes" }))).status, 400);
  const empty = await handler(patchRequest({}));
  assert.equal(empty.status, 400);
  assert.deepEqual(await empty.json(), {
    error: "Provide autoEnable or announce",
  });
  assert.equal(written, false);
});
