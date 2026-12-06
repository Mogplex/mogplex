/**
 * The app's single keyboard shortcut registry. Hooks mount these bindings,
 * the command palette shows their hints, and the shortcuts sheet lists them.
 */

export type ShortcutPlatform = "mac" | "other";
export type ShortcutScope = "global" | "control";

export type ShortcutId =
  | "command-palette"
  | "keyboard-shortcuts"
  | "toggle-sidebar"
  | "control-new-session"
  | "control-toggle-terminal"
  | "control-open-changes"
  | "control-open-files"
  | "control-open-plan"
  | "control-jump-session"
  | "control-previous-session"
  | "control-next-session"
  | "control-dismiss";

export type ShortcutDefinition = {
  id: ShortcutId;
  label: string;
  scope: ShortcutScope;
  /** Accepted `KeyboardEvent.key` values, lowercase. */
  keys: readonly string[];
  /** ⌘ on macOS, Ctrl elsewhere. */
  mod: boolean;
  /**
   * `"any"` accepts the key with or without Shift, for characters some
   * layouts only type with Shift (German and Swedish "/" is Shift+7).
   */
  shift?: boolean | "any";
  alt?: boolean;
  /** Fires while focus is in a text field, textarea, or contenteditable. */
  allowInEditable?: boolean;
  /**
   * In a text field the action does not run, but the key's browser default is
   * still blocked. For combos whose default would leave the page (⌘[ / ⌘] are
   * history Back/Forward) and that editors such as Monaco bind themselves.
   */
  blockInEditable?: boolean;
  /** Label for the key range when `keys` holds several alternatives. */
  keyLabel?: string;
};

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export const SHORTCUTS: readonly ShortcutDefinition[] = [
  {
    id: "command-palette",
    label: "Open command palette",
    scope: "global",
    keys: ["k"],
    mod: true,
    allowInEditable: true,
  },
  {
    id: "keyboard-shortcuts",
    label: "Show keyboard shortcuts",
    scope: "global",
    keys: ["/"],
    mod: true,
    shift: "any",
  },
  {
    id: "toggle-sidebar",
    label: "Collapse or expand navigation",
    scope: "global",
    keys: ["b"],
    mod: true,
  },
  {
    // Browsers reserve ⌘N / Ctrl+N for a new window and never deliver it.
    id: "control-new-session",
    label: "New session",
    scope: "control",
    keys: ["n"],
    mod: true,
    alt: true,
  },
  {
    id: "control-toggle-terminal",
    label: "Toggle terminal",
    scope: "control",
    keys: ["j"],
    mod: true,
    allowInEditable: true,
  },
  {
    id: "control-open-changes",
    label: "Open changes",
    scope: "control",
    keys: ["c"],
    mod: true,
    shift: true,
  },
  {
    id: "control-open-files",
    label: "Open files",
    scope: "control",
    keys: ["f"],
    mod: true,
    shift: true,
  },
  {
    id: "control-open-plan",
    label: "Open plan",
    scope: "control",
    keys: ["p"],
    mod: true,
    shift: true,
  },
  {
    id: "control-jump-session",
    label: "Go to session 1–9",
    scope: "control",
    keys: DIGITS,
    mod: true,
    keyLabel: "1–9",
  },
  {
    id: "control-previous-session",
    label: "Previous session",
    scope: "control",
    keys: ["["],
    mod: true,
    blockInEditable: true,
  },
  {
    id: "control-next-session",
    label: "Next session",
    scope: "control",
    keys: ["]"],
    mod: true,
    blockInEditable: true,
  },
  {
    id: "control-dismiss",
    label: "Restore split view or close terminal",
    scope: "control",
    keys: ["escape"],
    mod: false,
  },
];

const SHORTCUTS_BY_ID = new Map(SHORTCUTS.map((entry) => [entry.id, entry]));

export function getShortcut(id: ShortcutId): ShortcutDefinition {
  const shortcut = SHORTCUTS_BY_ID.get(id);
  if (!shortcut) throw new Error(`Unknown shortcut: ${id}`);
  return shortcut;
}

/** The subset of `KeyboardEvent` the matcher reads. */
export type ShortcutKeyEvent = {
  key: string;
  code?: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  target?: unknown;
};

export type ShortcutMatch = {
  id: ShortcutId;
  /** Position of the matched key in `keys`; the session number minus one for ⌘1–9. */
  index: number;
  /** Typed in a text field: block the browser default, skip the action. */
  blocked?: true;
};

const KEY_CODES: Record<string, string> = {
  "/": "Slash",
  "[": "BracketLeft",
  "]": "BracketRight",
};

function codeForKey(key: string): string | undefined {
  if (/^[a-z]$/.test(key)) return `Key${key.toUpperCase()}`;
  if (/^\d$/.test(key)) return `Digit${key}`;
  return KEY_CODES[key];
}

function primaryModifier(event: ShortcutKeyEvent, platform: ShortcutPlatform) {
  // macOS keeps Ctrl for text editing (Ctrl+K kills a line). Elsewhere the
  // Meta key rarely reaches the page, so accept it beside Ctrl.
  if (platform === "mac") return event.metaKey && !event.ctrlKey;
  return event.ctrlKey || event.metaKey;
}

function keyIndex(shortcut: ShortcutDefinition, event: ShortcutKeyEvent) {
  const key = event.key.toLowerCase();
  const byKey = shortcut.keys.indexOf(key);
  if (byKey !== -1) return byKey;
  // Option and Shift change the produced character (⌥N types "˜", ⇧1 types
  // "!"), so fall back to the physical key in those cases only.
  if (!event.altKey && !event.shiftKey) return -1;
  // A Shift-optional key already matched by character above on the layouts
  // that need Shift for it; by position, ⇧⌘/ would match "?" on US layouts.
  if (shortcut.shift === "any") return -1;
  if (!event.code) return -1;
  return shortcut.keys.findIndex((entry) => codeForKey(entry) === event.code);
}

type EditableLike = {
  tagName?: unknown;
  isContentEditable?: unknown;
  type?: unknown;
};

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** True when typing in `target` should keep keys that are not explicitly allowed. */
export function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as EditableLike;
  if (element.isContentEditable === true) return true;
  const tag = typeof element.tagName === "string" ? element.tagName : "";
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const type = typeof element.type === "string" ? element.type : "text";
  return !NON_TEXT_INPUT_TYPES.has(type);
}

function modifiersMatch(
  shortcut: ShortcutDefinition,
  event: ShortcutKeyEvent,
  platform: ShortcutPlatform
) {
  if (shortcut.mod !== primaryModifier(event, platform)) return false;
  if (!shortcut.mod && (event.metaKey || event.ctrlKey)) return false;
  if (shortcut.shift !== "any" && Boolean(shortcut.shift) !== event.shiftKey)
    return false;
  return Boolean(shortcut.alt) === event.altKey;
}

/** Resolve a keydown to the registered shortcut it triggers, if any. */
export function matchShortcut(
  event: ShortcutKeyEvent,
  platform: ShortcutPlatform,
  scope?: ShortcutScope
): ShortcutMatch | null {
  if (event.isComposing) return null;
  const editable = isEditableTarget(event.target);
  for (const shortcut of SHORTCUTS) {
    if (scope && shortcut.scope !== scope) continue;
    const blocked = editable && !shortcut.allowInEditable;
    if (blocked && !shortcut.blockInEditable) continue;
    if (!modifiersMatch(shortcut, event, platform)) continue;
    const index = keyIndex(shortcut, event);
    if (index === -1) continue;
    return blocked
      ? { id: shortcut.id, index, blocked }
      : { id: shortcut.id, index };
  }
  return null;
}

const KEY_LABELS: Record<string, string> = { escape: "Esc" };

/** Key caps for a shortcut, e.g. ["⌘", "⇧", "C"] or ["Ctrl", "Shift", "C"]. */
export function shortcutKeys(
  shortcut: ShortcutDefinition,
  platform: ShortcutPlatform
): string[] {
  const caps: string[] = [];
  if (platform === "mac") {
    // Apple's menu order: ⌥ ⇧ ⌘, then the key.
    if (shortcut.alt) caps.push("⌥");
    if (shortcut.shift === true) caps.push("⇧");
    if (shortcut.mod) caps.push("⌘");
  } else {
    if (shortcut.mod) caps.push("Ctrl");
    if (shortcut.alt) caps.push("Alt");
    if (shortcut.shift === true) caps.push("Shift");
  }
  const first = shortcut.keys[0] ?? "";
  caps.push(shortcut.keyLabel ?? KEY_LABELS[first] ?? first.toUpperCase());
  return caps;
}

/** One-string form for compact hints and `aria-keyshortcuts`-style labels. */
export function formatShortcut(
  shortcut: ShortcutDefinition,
  platform: ShortcutPlatform
): string {
  return shortcutKeys(shortcut, platform).join(platform === "mac" ? "" : "+");
}

/** Detect the shortcut platform from a navigator-like object. */
export function detectShortcutPlatform(
  nav: { platform?: string; userAgent?: string } | undefined
): ShortcutPlatform {
  const source = `${nav?.platform ?? ""} ${nav?.userAgent ?? ""}`;
  return /Mac|iPhone|iPad|iPod/i.test(source) ? "mac" : "other";
}

export type ShortcutAction = "ignore" | "block" | "run";

/**
 * What a listener does with a match: run its handler, only block the browser
 * default, or leave the key alone. Blocking wins over a missing handler and
 * over overlays, so ⌘[ / ⌘] never become history Back/Forward on Control.
 */
export function resolveShortcutAction(
  match: ShortcutMatch,
  context: {
    defaultPrevented: boolean;
    inOverlay: boolean;
    hasHandler: boolean;
  }
): ShortcutAction {
  const shortcut = getShortcut(match.id);
  // Editors (Monaco, xterm) swallow keys they also bind. Shortcuts that are
  // meant to work while typing still fire; the rest defer to them.
  if (context.defaultPrevented && !shortcut.allowInEditable) return "ignore";
  if (match.blocked || context.inOverlay)
    return shortcut.blockInEditable ? "block" : "ignore";
  return context.hasHandler ? "run" : "ignore";
}
