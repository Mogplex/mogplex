"use client";

import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CSSProperties } from "react";

import { ShortcutKeys } from "@/components/keyboard-shortcut-keys";
import { SHORTCUTS, type ShortcutScope } from "@/lib/keyboard/shortcuts";

const SECTIONS: Array<{ scope: ShortcutScope; heading: string }> = [
  { scope: "global", heading: "Everywhere" },
  { scope: "control", heading: "Command Center" },
];

// Board ov-shortcuts: a 400px right sheet, 28px section labels, flush cards
// of 36px rows. Full-screen with a back arrow below 1024px.
const SHEET_STYLE = { "--sheet-w": "400px" } as CSSProperties;

/** Lists every registry shortcut, grouped by where it works. */
export function KeyboardShortcutsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" style={SHEET_STYLE}>
        <SheetHeader>
          <SheetTitle>Keyboard shortcuts</SheetTitle>
        </SheetHeader>
        <SheetBody>
          <SheetDescription className="text-[13px]">
            While you type in a text field, only the command palette and
            terminal shortcuts work.
          </SheetDescription>
          {SECTIONS.map(({ scope, heading }) => (
            <section key={scope} aria-labelledby={`shortcuts-${scope}`}>
              <h3
                id={`shortcuts-${scope}`}
                className="text-muted-foreground mb-1 flex h-7 items-center text-xs"
              >
                {heading}
              </h3>
              <dl className="bg-card rounded-[10px] p-1 shadow-[0_0_0_1px_var(--line)]">
                {SHORTCUTS.filter((entry) => entry.scope === scope).map(
                  (entry) => (
                    <div
                      key={entry.id}
                      data-slot="shortcut-row"
                      className="flex h-9 min-w-0 items-center gap-2.5 rounded-lg px-3"
                    >
                      <dt className="text-secondary-foreground min-w-0 flex-1 truncate text-[13px]">
                        {entry.label}
                      </dt>
                      <dd className="flex-none">
                        <ShortcutKeys id={entry.id} />
                      </dd>
                    </div>
                  )
                )}
              </dl>
            </section>
          ))}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
