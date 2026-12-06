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
 * - Separately, a page may hide the phone status bar with
 *   {@link usePhoneStatusBarOptOut} (a full-screen editor, for example). It has
 *   its own owner, so it combines with a title and action; desktop keeps the
 *   bar on every route.
 */
export type ShellChrome = {
  title: string | null;
  action: ReactNode;
  /** Which caller wrote the current values; internal. */
  owner: symbol | null;
  /** Below 1024px, leave the status bar's summary row out. */
  phoneStatusBarHidden: boolean;
  /** Which caller hid the phone status bar; internal. */
  statusBarOwner: symbol | null;
};

export const useShellChrome = create<ShellChrome>(() => ({
  title: null,
  action: null,
  owner: null,
  phoneStatusBarHidden: false,
  statusBarOwner: null,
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

/**
 * Hides the status bar's phone summary row while the calling page is mounted
 * (and `hidden` is true). The latest caller owns the setting; an older page
 * leaving does not bring the row back under a newer one.
 */
export function usePhoneStatusBarOptOut(hidden = true) {
  useEffect(() => {
    if (!hidden) return;
    const owner = Symbol("phone-status-bar");
    useShellChrome.setState({
      phoneStatusBarHidden: true,
      statusBarOwner: owner,
    });
    return () => {
      if (useShellChrome.getState().statusBarOwner === owner)
        useShellChrome.setState({
          phoneStatusBarHidden: false,
          statusBarOwner: null,
        });
    };
  }, [hidden]);
}
