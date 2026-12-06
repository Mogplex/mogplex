"use client";

import { useEffect, type ReactNode } from "react";
import { create } from "zustand";

type ShellChrome = {
  /** Replaces the navigation label in the phone chrome. */
  title: string | null;
  /** A pill at the end of the phone chrome, in place of the avatar. */
  action: ReactNode;
};

export const useShellChrome = create<ShellChrome>(() => ({
  title: null,
  action: null,
}));

/**
 * Lets a page name itself and add one action in the 56px phone chrome
 * (`[[chrome:Title|Action]]` on the boards). Cleared when the page unmounts.
 */
export function useShellChromeOverride(
  title: string | null,
  action: ReactNode
) {
  useEffect(() => {
    useShellChrome.setState({ title, action });
  }, [title, action]);
  useEffect(
    () => () => useShellChrome.setState({ title: null, action: null }),
    []
  );
}
