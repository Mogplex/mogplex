import assert from "node:assert/strict";
import test from "node:test";
import {
  usePhoneStatusBarOptOut,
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

test("should hide the phone status bar for the opting page alongside its title", async () => {
  const cleanup = installControlHookDom();
  const { renderHook } = await import("@testing-library/react");
  const hidden = () => useShellChrome.getState().phoneStatusBarHidden;
  try {
    const editor = renderHook(
      ({ optOut }: { optOut: boolean }) => {
        useShellChromeOverride("Nightly triage", "Publish");
        usePhoneStatusBarOptOut(optOut);
      },
      { initialProps: { optOut: true } }
    );
    assert.equal(hidden(), true);
    assert.deepEqual(chrome(), { title: "Nightly triage", action: "Publish" });

    // Turning it off brings the row back without touching the chrome.
    editor.rerender({ optOut: false });
    assert.equal(hidden(), false);
    assert.equal(chrome().title, "Nightly triage");

    editor.rerender({ optOut: true });
    const newer = renderHook(() => usePhoneStatusBarOptOut());
    // An older page leaving must not restore the row under a newer opt-out.
    editor.unmount();
    assert.equal(hidden(), true);
    newer.unmount();
    assert.equal(hidden(), false);
  } finally {
    cleanup();
  }
});
