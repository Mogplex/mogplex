import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
// Static, like the hook's own import: a dynamic import() can load SWR's other
// module build, whose SWRConfig the hook would never see.
import { SWRConfig } from "swr";
import { installControlHookDom } from "../support/control-hook-dom";
import { installRadixDomGlobals } from "../support/radix-dom-globals";

type Posted = { action: string };

/**
 * A new-arrivals route that reports two fresh models and records every POST
 * body. The dialog reads it through useNewModels, so this is the boundary.
 */
function installArrivalsRoute() {
  const posted: Posted[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    // The dialog's rows read the models catalog for context and prices.
    if (String(url).endsWith("/api/models")) {
      return Response.json({
        models: [],
        catalog: [
          {
            id: "anthropic/one",
            name: "One",
            provider: "anthropic",
            context_length: 200_000,
            pricing_input: 0.000005,
            pricing_output: 0.000025,
            is_enabled: true,
          },
        ],
      });
    }
    if ((init?.method ?? "GET") === "POST") {
      posted.push(JSON.parse(String(init?.body)) as Posted);
      return Response.json({ ok: true });
    }
    return Response.json({
      autoEnable: true,
      models: [
        { id: "anthropic/one", name: "One", provider: "anthropic" },
        { id: "openai/two", name: "Two", provider: "openai" },
      ],
    });
  }) as typeof fetch;
  return { posted, restore: () => (globalThis.fetch = original) };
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

async function renderDialog() {
  const route = installArrivalsRoute();
  const [{ render, screen }, { NewModelsDialog }] = await Promise.all([
    import("@testing-library/react"),
    import("../../components/new-models-dialog"),
  ]);
  render(
    createElement(
      SWRConfig,
      { value: { provider: () => new Map(), dedupingInterval: 0 } },
      createElement(NewModelsDialog)
    )
  );
  const dialog = await screen.findByRole("dialog");
  return {
    dialog,
    route,
    async cleanup() {
      const { cleanup } = await import("@testing-library/react");
      cleanup();
      // Radix's focus scope fires its unmount event from a 0ms timer; let it
      // run while the JSDOM Event classes are still installed.
      await new Promise((resolve) => setTimeout(resolve, 0));
      route.restore();
    },
  };
}

test("should not focus any button when the new models dialog opens", async () => {
  const view = await renderDialog();
  try {
    const { waitFor } = await import("@testing-library/react");
    // Compare identities, not elements: a failing assert would try to print
    // a whole JSDOM node tree.
    await waitFor(() =>
      assert.ok(
        document.activeElement === view.dialog,
        `focus is on <${document.activeElement?.tagName.toLowerCase()}> "${document.activeElement?.textContent}", not the dialog`
      )
    );
    assert.equal(
      document.querySelector("button:focus")?.textContent,
      undefined
    );
  } finally {
    await view.cleanup();
  }
});

test("should hide the announcement for good when Don't show again is clicked", async () => {
  const view = await renderDialog();
  try {
    const { fireEvent, screen, waitFor } =
      await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: "Don't show again" }));
    await waitFor(() =>
      assert.deepEqual(view.route.posted, [{ action: "hide" }])
    );
    await waitFor(() =>
      assert.equal(screen.queryByRole("dialog") === null, true)
    );
  } finally {
    await view.cleanup();
  }
});

test("should only acknowledge the current models when Got it is clicked", async () => {
  const view = await renderDialog();
  try {
    const { fireEvent, screen, waitFor } =
      await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() =>
      assert.deepEqual(view.route.posted, [{ action: "dismiss" }])
    );
  } finally {
    await view.cleanup();
  }
});

test("should list each model with its provider, context and prices and an enabled switch", async () => {
  const view = await renderDialog();
  try {
    const { screen, waitFor } = await import("@testing-library/react");
    await waitFor(() =>
      assert.ok(
        screen.queryByText(
          "Anthropic · 200k context · $5.00 in / $25.00 out per 1M"
        )
      )
    );
    const known = screen.getByRole("switch", { name: "One enabled" });
    assert.equal(known.getAttribute("aria-checked"), "true");
    assert.equal(known.hasAttribute("disabled"), false);
    // Not in the catalog: the provider alone, and no switch to act on.
    assert.ok(screen.getByText("OpenAI"));
    assert.equal(
      screen
        .getByRole("switch", { name: "Two enabled" })
        .hasAttribute("disabled"),
      true
    );
  } finally {
    await view.cleanup();
  }
});
