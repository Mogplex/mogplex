import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
// Static, like the hook's own import: a dynamic import() can load SWR's other
// module build, whose SWRConfig the hook would never see.
import { SWRConfig } from "swr";
import { installControlHookDom } from "../support/control-hook-dom";
import { installRadixDomGlobals } from "../support/radix-dom-globals";

type Settings = { autoEnable: boolean; announce: boolean };

/** The new-arrivals route with the given settings; records PATCH bodies. */
function installSettingsRoute(settings: Settings) {
  const patched: unknown[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      patched.push(JSON.parse(String(init.body)));
      return Response.json({ ok: true });
    }
    return Response.json({ models: [], ...settings });
  }) as typeof fetch;
  return { patched, restore: () => (globalThis.fetch = original) };
}

// One DOM for the whole file: Testing Library binds `screen` to the document
// it first sees, so a fresh JSDOM per test would leave it querying a dead one.
let restoreDom: () => void = () => {};
let restoreGlobals: () => void = () => {};
test.before(() => {
  restoreDom = installControlHookDom();
  restoreGlobals = installRadixDomGlobals();
});
test.after(() => {
  restoreGlobals();
  restoreDom();
});

async function renderPolicy(settings: Settings) {
  const route = installSettingsRoute(settings);
  const [{ render, screen, waitFor }, { NewModelsPolicy }] = await Promise.all([
    import("@testing-library/react"),
    import("../../components/models/new-models-policy"),
  ]);
  render(
    createElement(
      SWRConfig,
      { value: { provider: () => new Map(), dedupingInterval: 0 } },
      createElement(NewModelsPolicy)
    )
  );
  const announce = screen.getByRole("switch", {
    name: /Announce new models/,
  });
  // Wait for the route's answer to replace the hook's defaults.
  await waitFor(() =>
    assert.equal(
      announce.getAttribute("aria-checked"),
      String(settings.announce)
    )
  );
  return {
    announce,
    route,
    async cleanup() {
      const { cleanup } = await import("@testing-library/react");
      cleanup();
      await new Promise((resolve) => setImmediate(resolve));
      route.restore();
    },
  };
}

test("should show the announcement switch off after Don't show again", async () => {
  const view = await renderPolicy({ autoEnable: true, announce: false });
  try {
    assert.equal(view.announce.getAttribute("aria-checked"), "false");
  } finally {
    await view.cleanup();
  }
});

test("should turn the announcement back on without touching auto-enable", async () => {
  const view = await renderPolicy({ autoEnable: true, announce: false });
  try {
    const { fireEvent, waitFor } = await import("@testing-library/react");
    fireEvent.click(view.announce);
    await waitFor(() =>
      assert.deepEqual(view.route.patched, [{ announce: true }])
    );
    assert.equal(view.announce.getAttribute("aria-checked"), "true");
  } finally {
    await view.cleanup();
  }
});

test("should disable the announcement switch while auto-enable is off", async () => {
  const view = await renderPolicy({ autoEnable: false, announce: true });
  try {
    assert.equal(view.announce.hasAttribute("disabled"), true);
  } finally {
    await view.cleanup();
  }
});
