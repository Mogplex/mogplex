import type { ShortcutId } from "@/lib/keyboard/shortcuts";

export type PaletteActionItem = {
  key: string;
  value: string;
  label: string;
  icon: string;
  shortcut?: ShortcutId;
};

export const QUICK_ACTIONS: PaletteActionItem[] = [
  {
    key: "sync-repos",
    value: "sync github repos",
    label: "Sync GitHub",
    icon: "↻",
  },
  {
    key: "toggle-theme",
    value: "toggle theme dark light",
    label: "Toggle Theme",
    icon: "◐",
  },
  {
    key: "keyboard-shortcuts",
    value: "keyboard shortcuts hotkeys keys help",
    label: "Keyboard shortcuts",
    icon: "⌨",
    shortcut: "keyboard-shortcuts",
  },
];
