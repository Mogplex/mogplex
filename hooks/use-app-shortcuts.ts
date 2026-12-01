"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { APP_SIDEBAR_TOGGLE_EVENT } from "@/lib/keyboard/app-sidebar-toggle";
import {
  detectShortcutPlatform,
  matchShortcut,
  resolveShortcutAction,
  type ShortcutId,
  type ShortcutMatch,
  type ShortcutPlatform,
  type ShortcutScope,
} from "@/lib/keyboard/shortcuts";

/** Return `false` when the shortcut had nothing to act on, so the key keeps its default. */
export type ShortcutHandlers = Partial<
  Record<ShortcutId, (match: ShortcutMatch) => boolean | void>
>;

const OVERLAY_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

function isInsideOverlay(target: EventTarget | null) {
  return target instanceof Element && target.closest(OVERLAY_SELECTOR) !== null;
}

const subscribeToNothing = () => () => {};

/** ⌘ on macOS, Ctrl elsewhere. Renders the macOS caps on the server. */
export function useShortcutPlatform(): ShortcutPlatform {
  return useSyncExternalStore(
    subscribeToNothing,
    () => detectShortcutPlatform(navigator),
    () => "mac"
  );
}

/**
 * Mounts one keydown listener for the registry shortcuts of `scope`. Handlers
 * may change every render; the listener always calls the latest ones.
 */
export function useShortcutListener(
  scope: ShortcutScope,
  handlers: ShortcutHandlers,
  options: { ignoreInOverlays?: boolean } = {}
) {
  const handlersRef = useRef(handlers);
  // Layout effect, not a passive one: a key pressed right after a render must
  // see that render's state (⌘J twice must open, then close).
  useLayoutEffect(() => {
    handlersRef.current = handlers;
  });
  const ignoreInOverlays = options.ignoreInOverlays ?? false;

  useEffect(() => {
    const platform = detectShortcutPlatform(navigator);
    const onKeyDown = (event: KeyboardEvent) => {
      const match = matchShortcut(event, platform, scope);
      if (!match) return;
      const handler = handlersRef.current[match.id];
      const action = resolveShortcutAction(match, {
        defaultPrevented: event.defaultPrevented,
        inOverlay: ignoreInOverlays && isInsideOverlay(event.target),
        hasHandler: Boolean(handler),
      });
      if (action === "ignore") return;
      if (action === "run" && handler?.(match) === false) return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ignoreInOverlays, scope]);
}

/** Global shortcuts: command palette, shortcuts sheet, navigation collapse. */
export function useAppShortcuts(handlers: {
  togglePalette: () => void;
  toggleShortcutsSheet: () => void;
  toggleSidebar: () => void;
}) {
  useShortcutListener("global", {
    "command-palette": handlers.togglePalette,
    "keyboard-shortcuts": handlers.toggleShortcutsSheet,
    "toggle-sidebar": handlers.toggleSidebar,
  });
}

/** Lets the app sidebar react to ⌘B without owning the key binding. */
export function useAppSidebarToggle(onToggle: () => void) {
  const onToggleRef = useRef(onToggle);
  // Updated during commit so ⌘B pressed twice in quick succession reads the
  // state the first press produced, not the render before it.
  useLayoutEffect(() => {
    onToggleRef.current = onToggle;
  });
  useEffect(() => {
    // The toggle arrives as a custom window event, which React schedules at
    // default priority rather than as discrete input. Commit it now so the
    // next ⌘B, however soon, reads the collapsed or expanded state it made.
    const listener = () => flushSync(() => onToggleRef.current());
    window.addEventListener(APP_SIDEBAR_TOGGLE_EVENT, listener);
    return () => window.removeEventListener(APP_SIDEBAR_TOGGLE_EVENT, listener);
  }, []);
}
