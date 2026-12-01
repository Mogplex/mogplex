"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ShortcutKeys } from "@/components/keyboard-shortcut-keys";
import { SHORTCUTS, type ShortcutScope } from "@/lib/keyboard/shortcuts";

const SECTIONS: Array<{ scope: ShortcutScope; heading: string }> = [
  { scope: "global", heading: "Everywhere" },
  { scope: "control", heading: "Command Center" },
];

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
      <SheetContent side="right" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Keyboard shortcuts</SheetTitle>
          <SheetDescription>
            While you type in a text field, only the command palette and
            terminal shortcuts work.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          {SECTIONS.map(({ scope, heading }) => (
            <section key={scope} aria-labelledby={`shortcuts-${scope}`}>
              <h3
                id={`shortcuts-${scope}`}
                className="mb-2 text-xs font-medium text-muted-foreground"
              >
                {heading}
              </h3>
              <dl className="divide-y divide-border rounded-lg border border-border">
                {SHORTCUTS.filter((entry) => entry.scope === scope).map(
                  (entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-4 px-3 py-2 text-sm"
                    >
                      <dt>{entry.label}</dt>
                      <dd>
                        <ShortcutKeys id={entry.id} />
                      </dd>
                    </div>
                  )
                )}
              </dl>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
