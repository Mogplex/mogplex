import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { useReviewViewed } from "../../components/control/review/use-review-state";
import type { SandboxChangedFile } from "../../lib/sandbox/changes";

const FILE: SandboxChangedFile = {
  path: "src/app.ts",
  status: "modified",
  additions: 1,
  deletions: 1,
  contentHash: "blob-a",
};
const KEY = "mogplex.control.review.viewed.session-1";

async function withDom(
  run: (
    storage: Storage,
    lib: typeof import("@testing-library/react")
  ) => Promise<void>
) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://app.test/control",
  });
  const values = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(values))
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  try {
    await run(dom.window.localStorage, await import("@testing-library/react"));
  } finally {
    dom.window.close();
    for (const key of Object.keys(values)) {
      if (descriptors[key])
        Object.defineProperty(globalThis, key, descriptors[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("viewed marks persist across visits and opening a session writes nothing", () =>
  withDom(async (storage, { renderHook, act }) => {
    const first = renderHook(() => useReviewViewed("session-1"));
    assert.equal(storage.getItem(KEY), null);
    act(() => first.result.current[1](FILE));
    assert.deepEqual(Object.keys(first.result.current[0]), ["src/app.ts"]);
    assert.notEqual(storage.getItem(KEY), null);
    first.unmount();

    // A later visit reads the stored mark back.
    const second = renderHook(() => useReviewViewed("session-1"));
    assert.deepEqual(second.result.current[0], first.result.current[0]);
    second.unmount();

    const other = renderHook(() => useReviewViewed("session-2"));
    assert.deepEqual(other.result.current[0], {});
    assert.equal(
      storage.getItem("mogplex.control.review.viewed.session-2"),
      null
    );
    other.unmount();
  }));

test("clearing the last mark removes the session's entry", () =>
  withDom(async (storage, { renderHook, act }) => {
    const view = renderHook(() => useReviewViewed("session-1"));
    act(() => view.result.current[1](FILE));
    assert.notEqual(storage.getItem(KEY), null);
    act(() => view.result.current[1](FILE));
    assert.equal(storage.getItem(KEY), null);
    view.unmount();
  }));

test("opening review removes only unreadable review entries", () =>
  withDom(async (storage, { renderHook, act }) => {
    const seed = renderHook(() => useReviewViewed("kept"));
    act(() => seed.result.current[1](FILE));
    seed.unmount();
    const kept = storage.getItem("mogplex.control.review.viewed.kept");
    storage.setItem("mogplex.control.review.viewed.broken", "{");
    storage.setItem("mogplex.control.tools.width", "{");

    const view = renderHook(() => useReviewViewed("session-1"));
    assert.equal(storage.getItem("mogplex.control.review.viewed.broken"), null);
    assert.equal(storage.getItem("mogplex.control.review.viewed.kept"), kept);
    assert.equal(storage.getItem("mogplex.control.tools.width"), "{");
    view.unmount();
  }));
