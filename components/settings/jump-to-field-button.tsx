"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

const FOCUSABLE =
  "input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)";

/**
 * Moves to a form on the page and focuses its first usable field. Settings
 * pages use it as their phone chrome action (`PageHead phoneAction`) when the
 * primary action is a form further down the page (Invite, Add credit). The
 * props are static, so a module-level element satisfies the chrome's
 * stable-action contract.
 */
export function JumpToFieldButton({
  targetId,
  children,
}: {
  targetId: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      onClick={() => {
        const target = document.getElementById(targetId);
        if (!target) return;
        const field = target.matches(FOCUSABLE)
          ? target
          : target.querySelector<HTMLElement>(FOCUSABLE);
        // Scroll the field itself: a tall section centred whole could leave
        // the field off-screen, and the focus below does not scroll.
        (field ?? target).scrollIntoView({
          block: "center",
          behavior: "smooth",
        });
        field?.focus({ preventScroll: true });
      }}
    >
      {children}
    </Button>
  );
}
