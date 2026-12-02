import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
// Static, like the hook's own import: a dynamic import() can load SWR's other
// module build, whose SWRConfig the hook would never see.
import { SWRConfig } from "swr";
import { installControlHookDom } from "../support/control-hook-dom";

type Posted = { action: string };

/**
 * A new-arrivals route that reports two fresh models and records every POST
 * body. The dialog reads it through useNewModels, so this is the boundary.
 */
function installArrivalsRoute() {
  const posted: Posted[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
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

const DOM_GLOBALS = new Set([
  "Element",
  "Node",
  "NodeFilter",
  "MutationObserver",
  "getComputedStyle",
  // Node ships its own Event classes, which JSDOM nodes refuse to dispatch.
  "Event",
  "CustomEvent",
  "UIEvent",
  "FocusEvent",
  "KeyboardEvent",
  "MouseEvent",
  "PointerEvent",
]);

/**
 * Radix's focus scope and portal reach for DOM globals (element classes,
 * NodeFilter, getComputedStyle, JSDOM's event classes) that the bare JSDOM
 * install leaves on window. Expose them for the test and restore after.
 */
function installBrowserGlobals() {
  const view = (globalThis as unknown as { window: Record<string, unknown> })
    .window;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const key of Object.getOwnPropertyNames(view)) {
    if (!(DOM_GLOBALS.has(key) || key.startsWith("HTML"))) continue;
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    const value = view[key];
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value:
        key === "getComputedStyle"
          ? (value as (...args: unknown[]) => unknown).bind(view)
          : value,
    });
  }
  return () => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}

// One DOM for the whole file: Testing Library binds `screen` to the document
// it first sees, so a fresh JSDOM per test would leave it querying a dead one.
let restoreDom: () => void = () => {};
let restoreGlobals: () => void = () => {};
test.before(() => {
  restoreDom = installControlHookDom();
  restoreGlobals = installBrowserGlobals();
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
      await new Promise((resolve) => setImmediate(resolve));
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
