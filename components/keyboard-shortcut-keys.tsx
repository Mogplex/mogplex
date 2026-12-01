"use client";

import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { useShortcutPlatform } from "@/hooks/use-app-shortcuts";
import {
  getShortcut,
  shortcutKeys,
  type ShortcutId,
} from "@/lib/keyboard/shortcuts";

/** Platform key caps for a registry shortcut, e.g. ⌘ ⇧ C. */
export function ShortcutKeys({
  id,
  className,
}: {
  id: ShortcutId;
  className?: string;
}) {
  const platform = useShortcutPlatform();
  const shortcut = getShortcut(id);
  return (
    <KbdGroup className={className} data-shortcut={id}>
      {shortcutKeys(shortcut, platform).map((cap) => (
        <Kbd key={cap}>{cap}</Kbd>
      ))}
    </KbdGroup>
  );
}
