import type { PaletteIconName } from "@/components/palette-icons";
import type { ShortcutId } from "@/lib/keyboard/shortcuts";

export type PaletteActionItem = {
  key: string;
  value: string;
  label: string;
  icon: PaletteIconName;
  shortcut?: ShortcutId;
};

export const QUICK_ACTIONS: PaletteActionItem[] = [
  {
    key: "sync-repos",
    value: "sync github repos",
    label: "Sync GitHub",
    icon: "refresh",
  },
  {
    key: "toggle-theme",
    value: "toggle theme dark light",
    label: "Toggle theme",
    icon: "sun",
  },
  {
    key: "keyboard-shortcuts",
    value: "keyboard shortcuts hotkeys keys help",
    label: "Keyboard shortcuts",
    icon: "keyboard",
    shortcut: "keyboard-shortcuts",
  },
  {
    key: "open-docs",
    value: "open docs documentation help guide",
    label: "Open docs",
    icon: "external",
  },
];
