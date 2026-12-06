import assert from "node:assert/strict";
import test from "node:test";

import { getShortcut, shortcutKeys } from "@/lib/keyboard/shortcuts";

test("mac key caps follow Apple's menu order: option, shift, command, key", () => {
  assert.deepEqual(shortcutKeys(getShortcut("control-new-session"), "mac"), [
    "⌥",
    "⌘",
    "N",
  ]);
  assert.deepEqual(shortcutKeys(getShortcut("control-open-changes"), "mac"), [
    "⇧",
    "⌘",
    "C",
  ]);
  assert.deepEqual(shortcutKeys(getShortcut("command-palette"), "mac"), [
    "⌘",
    "K",
  ]);
});

test("other platforms keep Ctrl, Alt, Shift order", () => {
  assert.deepEqual(shortcutKeys(getShortcut("control-new-session"), "other"), [
    "Ctrl",
    "Alt",
    "N",
  ]);
  assert.deepEqual(shortcutKeys(getShortcut("control-open-changes"), "other"), [
    "Ctrl",
    "Shift",
    "C",
  ]);
});
