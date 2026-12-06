"use client";

import type { ReactNode } from "react";

import { useShellChromeOverride } from "@/hooks/use-shell-chrome";

/**
 * Puts a page's primary action in the phone chrome (below 1024px), in place
 * of the avatar, keeping the route's own title. `action` must be stable
 * (hoisted or memoized): see the contract in hooks/use-shell-chrome.ts.
 */
export function PagePhoneAction({ action }: { action: ReactNode }) {
  useShellChromeOverride(null, action);
  return null;
}
