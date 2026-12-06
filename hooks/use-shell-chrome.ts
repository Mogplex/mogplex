"use client";

import { useEffect, type ReactNode } from "react";
import { create } from "zustand";

/**
 * The page's contribution to the shell's top bar (`components/top-bar.tsx`).
 *
 * Contract:
 * - Below 1024px the 56px phone chrome shows `title` in place of the route
 *   label, and `action` at the end of the bar in place of the avatar
 *   (`[[chrome:Title|Action]]` on the boards). Desktop is unchanged.
 * - One page owns the chrome at a time: the most recently mounted page that
 *   calls {@link useShellChromeOverride}. Its values clear when it unmounts,
 *   unless a newer page has taken over.
 * - `null` means "use the shell default" for either field.
 * - Pass a memoized `action`; a new element each render rewrites the store.
 */
export type ShellChrome = {
  title: string | null;
  action: ReactNode;
  /** Which caller wrote the current values; internal. */
  owner: symbol | null;
};

export const useShellChrome = create<ShellChrome>(() => ({
  title: null,
  action: null,
  owner: null,
}));

/** Names the page and adds one action in the shell's phone chrome. */
export function useShellChromeOverride(
  title: string | null,
  action: ReactNode
) {
  useEffect(() => {
    const owner = Symbol("shell-chrome");
    useShellChrome.setState({ title, action, owner });
    return () => {
      if (useShellChrome.getState().owner === owner)
        useShellChrome.setState({ title: null, action: null, owner: null });
    };
  }, [title, action]);
}
