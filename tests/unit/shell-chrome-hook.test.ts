import assert from "node:assert/strict";
import test from "node:test";
import {
  useShellChrome,
  useShellChromeOverride,
} from "../../hooks/use-shell-chrome";
import { installControlHookDom } from "../support/control-hook-dom";

const chrome = () => {
  const { title, action } = useShellChrome.getState();
  return { title, action };
};

test("should give the chrome to the latest page and restore the default when it unmounts", async () => {
  const cleanup = installControlHookDom();
  const { renderHook } = await import("@testing-library/react");
  try {
    const first = renderHook(() => useShellChromeOverride("Session", "New"));
    assert.deepEqual(chrome(), { title: "Session", action: "New" });
    const second = renderHook(() => useShellChromeOverride("Usage", null));
    assert.deepEqual(chrome(), { title: "Usage", action: null });

    // An older page leaving must not clear the newer page's chrome.
    first.unmount();
    assert.deepEqual(chrome(), { title: "Usage", action: null });
    second.unmount();
    assert.deepEqual(chrome(), { title: null, action: null });
  } finally {
    cleanup();
  }
});

test("should follow a page's title as it changes", async () => {
  const cleanup = installControlHookDom();
  const { renderHook } = await import("@testing-library/react");
  try {
    const page = renderHook(
      ({ title }: { title: string }) => useShellChromeOverride(title, null),
      { initialProps: { title: "New session" } }
    );
    page.rerender({ title: "Refresh welcome page" });
    assert.equal(chrome().title, "Refresh welcome page");
    page.unmount();
    assert.equal(chrome().title, null);
  } finally {
    cleanup();
  }
});
