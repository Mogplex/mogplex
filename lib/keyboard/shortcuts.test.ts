import { describe, expect, it } from "vitest";
import {
  SHORTCUTS,
  detectShortcutPlatform,
  formatShortcut,
  getShortcut,
  isEditableTarget,
  matchShortcut,
  resolveShortcutAction,
  shortcutKeys,
  type ShortcutKeyEvent,
} from "./shortcuts";
import { adjacentSession, sessionAtPosition } from "./session-navigation";

function keydown(
  key: string,
  modifiers: Partial<Omit<ShortcutKeyEvent, "key">> = {}
): ShortcutKeyEvent {
  return {
    key,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...modifiers,
  };
}

const textarea = { tagName: "TEXTAREA" };
const checkbox = { tagName: "INPUT", type: "checkbox" };

describe("SHORTCUTS registry", () => {
  it("should give every shortcut a unique id, a label, and at least one key", () => {
    const ids = SHORTCUTS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of SHORTCUTS) {
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.keys.length).toBeGreaterThan(0);
    }
  });

  it("should not register two shortcuts for the same key combination", () => {
    const combos = SHORTCUTS.flatMap((entry) =>
      entry.keys.map(
        (key) =>
          `${entry.mod}:${Boolean(entry.shift)}:${Boolean(entry.alt)}:${key}`
      )
    );
    expect(new Set(combos).size).toBe(combos.length);
  });

  it("should only let the palette, terminal, and nothing else fire inside text fields", () => {
    const allowed = SHORTCUTS.filter((entry) => entry.allowInEditable).map(
      (entry) => entry.id
    );
    expect(allowed.sort()).toEqual(
      ["command-palette", "control-toggle-terminal"].sort()
    );
  });
});

describe("matchShortcut", () => {
  it("should match ⌘K on macOS and Ctrl+K elsewhere", () => {
    expect(matchShortcut(keydown("k", { metaKey: true }), "mac")).toEqual({
      id: "command-palette",
      index: 0,
    });
    expect(matchShortcut(keydown("k", { ctrlKey: true }), "other")?.id).toBe(
      "command-palette"
    );
  });

  it("should leave Ctrl+K to macOS text editing", () => {
    expect(matchShortcut(keydown("k", { ctrlKey: true }), "mac")).toBeNull();
  });

  it("should require the exact Shift and Option state", () => {
    expect(
      matchShortcut(keydown("C", { metaKey: true, shiftKey: true }), "mac")?.id
    ).toBe("control-open-changes");
    expect(matchShortcut(keydown("c", { metaKey: true }), "mac")).toBeNull();
    expect(
      matchShortcut(keydown("k", { metaKey: true, altKey: true }), "mac")
    ).toBeNull();
  });

  it("should match ⌘/ on layouts that type the slash with Shift", () => {
    // German QWERTZ: "/" is Shift+7.
    expect(
      matchShortcut(
        keydown("/", { ctrlKey: true, shiftKey: true, code: "Digit7" }),
        "other"
      )?.id
    ).toBe("keyboard-shortcuts");
    expect(matchShortcut(keydown("/", { metaKey: true }), "mac")?.id).toBe(
      "keyboard-shortcuts"
    );
    expect(formatShortcut(getShortcut("keyboard-shortcuts"), "mac")).toBe("⌘/");
  });

  it("should not match ⇧⌘/ where Shift turns the slash into a question mark", () => {
    // US layout: Shift+/ types "?" on the same physical key.
    expect(
      matchShortcut(
        keydown("?", { metaKey: true, shiftKey: true, code: "Slash" }),
        "mac"
      )
    ).toBeNull();
  });

  it("should match ⌥⌘N by physical key when Option changes the character", () => {
    expect(
      matchShortcut(
        keydown("˜", { metaKey: true, altKey: true, code: "KeyN" }),
        "mac"
      )?.id
    ).toBe("control-new-session");
    expect(matchShortcut(keydown("n", { metaKey: true }), "mac")).toBeNull();
  });

  it("should follow the typed character on other layouts when no modifier changes it", () => {
    // Dvorak: the physical J key types "h", so ⌘H must not toggle the terminal.
    expect(
      matchShortcut(keydown("h", { metaKey: true, code: "KeyJ" }), "mac")
    ).toBeNull();
  });

  it("should report which session number ⌘1–9 asked for", () => {
    expect(matchShortcut(keydown("3", { metaKey: true }), "mac")).toEqual({
      id: "control-jump-session",
      index: 2,
    });
    expect(matchShortcut(keydown("0", { metaKey: true }), "mac")).toBeNull();
  });

  it("should ignore non-allowed shortcuts while typing in a text field", () => {
    expect(
      matchShortcut(keydown("/", { metaKey: true, target: textarea }), "mac")
    ).toBeNull();
    expect(
      matchShortcut(keydown("Escape", { target: textarea }), "mac")
    ).toBeNull();
    expect(
      matchShortcut(keydown("1", { metaKey: true, target: textarea }), "mac")
    ).toBeNull();
  });

  it("should block ⌘[ / ⌘] in a text field without running them", () => {
    // Their browser default is history Back/Forward, which would leave the page.
    expect(
      matchShortcut(keydown("[", { metaKey: true, target: textarea }), "mac")
    ).toEqual({ id: "control-previous-session", index: 0, blocked: true });
    expect(
      matchShortcut(keydown("]", { ctrlKey: true, target: textarea }), "other")
    ).toEqual({ id: "control-next-session", index: 0, blocked: true });
    expect(matchShortcut(keydown("[", { metaKey: true }), "mac")).toEqual({
      id: "control-previous-session",
      index: 0,
    });
  });

  it("should still fire ⌘K and ⌘J while typing in a text field", () => {
    expect(
      matchShortcut(keydown("k", { metaKey: true, target: textarea }), "mac")
        ?.id
    ).toBe("command-palette");
    expect(
      matchShortcut(keydown("j", { metaKey: true, target: textarea }), "mac")
        ?.id
    ).toBe("control-toggle-terminal");
  });

  it("should never claim Enter or Shift+Enter from composers", () => {
    expect(matchShortcut(keydown("Enter"), "mac")).toBeNull();
    expect(
      matchShortcut(keydown("Enter", { shiftKey: true }), "mac")
    ).toBeNull();
    expect(
      matchShortcut(
        keydown("Enter", { metaKey: true, target: textarea }),
        "mac"
      )
    ).toBeNull();
  });

  it("should treat Escape with a modifier as a different key", () => {
    expect(matchShortcut(keydown("Escape"), "mac")?.id).toBe("control-dismiss");
    expect(
      matchShortcut(keydown("Escape", { ctrlKey: true }), "mac")
    ).toBeNull();
  });

  it("should filter by scope", () => {
    expect(
      matchShortcut(keydown("j", { metaKey: true }), "mac", "global")
    ).toBeNull();
    expect(
      matchShortcut(keydown("b", { metaKey: true }), "mac", "control")
    ).toBeNull();
    expect(
      matchShortcut(keydown("b", { metaKey: true }), "mac", "global")?.id
    ).toBe("toggle-sidebar");
  });

  it("should ignore keys while an input method is composing", () => {
    expect(
      matchShortcut(keydown("k", { metaKey: true, isComposing: true }), "mac")
    ).toBeNull();
  });
});

describe("isEditableTarget", () => {
  it("should treat text inputs, textareas, selects, and contenteditable as editable", () => {
    expect(isEditableTarget({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isEditableTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget({ tagName: "SELECT" })).toBe(true);
    expect(isEditableTarget({ tagName: "DIV", isContentEditable: true })).toBe(
      true
    );
  });

  it("should not treat buttons, checkboxes, or the page as editable", () => {
    expect(isEditableTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isEditableTarget(checkbox)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe("shortcut labels", () => {
  it("should render platform key caps", () => {
    const changes = getShortcut("control-open-changes");
    // Apple's menu order on macOS (⌥ ⇧ ⌘, then the key); Ctrl, Alt, Shift elsewhere.
    expect(shortcutKeys(changes, "mac")).toEqual(["⇧", "⌘", "C"]);
    expect(shortcutKeys(getShortcut("control-new-session"), "mac")).toEqual([
      "⌥",
      "⌘",
      "N",
    ]);
    expect(shortcutKeys(getShortcut("control-new-session"), "other")).toEqual([
      "Ctrl",
      "Alt",
      "N",
    ]);
    expect(formatShortcut(changes, "other")).toBe("Ctrl+Shift+C");
    expect(formatShortcut(getShortcut("control-jump-session"), "mac")).toBe(
      "⌘1–9"
    );
    expect(formatShortcut(getShortcut("control-dismiss"), "mac")).toBe("Esc");
    expect(formatShortcut(getShortcut("control-new-session"), "other")).toBe(
      "Ctrl+Alt+N"
    );
  });

  it("should detect macOS and iPadOS as mac", () => {
    expect(detectShortcutPlatform({ platform: "MacIntel" })).toBe("mac");
    expect(
      detectShortcutPlatform({ userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0)" })
    ).toBe("mac");
    expect(detectShortcutPlatform({ platform: "Win32" })).toBe("other");
    expect(detectShortcutPlatform(undefined)).toBe("other");
  });
});

describe("session navigation", () => {
  const ids = ["a", "b", "c"];

  it("should jump to the Nth session and ignore positions past the end", () => {
    expect(sessionAtPosition(ids, 1)).toBe("b");
    expect(sessionAtPosition(ids, 5)).toBeNull();
  });

  it("should step to neighbours and stop at either end", () => {
    expect(adjacentSession(ids, "b", 1)).toBe("c");
    expect(adjacentSession(ids, "b", -1)).toBe("a");
    expect(adjacentSession(ids, "c", 1)).toBeNull();
    expect(adjacentSession(ids, "a", -1)).toBeNull();
  });

  it("should start from the first session when none is selected", () => {
    expect(adjacentSession(ids, null, 1)).toBe("a");
    expect(adjacentSession(ids, "missing", -1)).toBe("a");
    expect(adjacentSession([], "a", 1)).toBeNull();
  });
});

describe("resolveShortcutAction", () => {
  const plain = { defaultPrevented: false, inOverlay: false, hasHandler: true };
  const previous = { id: "control-previous-session", index: 0 } as const;
  const blockedPrevious = { ...previous, blocked: true } as const;

  it("should run a matched shortcut that has a handler", () => {
    expect(resolveShortcutAction(previous, plain)).toBe("run");
  });

  it("should still block ⌘[ / ⌘] inside an overlay such as the command palette", () => {
    expect(
      resolveShortcutAction(blockedPrevious, { ...plain, inOverlay: true })
    ).toBe("block");
    expect(resolveShortcutAction(previous, { ...plain, inOverlay: true })).toBe(
      "block"
    );
  });

  it("should block ⌘[ / ⌘] typed in a text field even without a handler", () => {
    expect(
      resolveShortcutAction(blockedPrevious, { ...plain, hasHandler: false })
    ).toBe("block");
  });

  it("should leave other shortcuts alone inside overlays or without a handler", () => {
    const terminal = { id: "control-toggle-terminal", index: 0 } as const;
    expect(resolveShortcutAction(terminal, { ...plain, inOverlay: true })).toBe(
      "ignore"
    );
    expect(
      resolveShortcutAction(terminal, { ...plain, hasHandler: false })
    ).toBe("ignore");
  });

  it("should defer to an editor that already handled the key unless the shortcut works while typing", () => {
    const handled = { ...plain, defaultPrevented: true };
    expect(resolveShortcutAction(previous, handled)).toBe("ignore");
    expect(
      resolveShortcutAction({ id: "command-palette", index: 0 }, handled)
    ).toBe("run");
  });
});
