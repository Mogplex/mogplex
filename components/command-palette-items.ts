import type { ShortcutId } from "@/lib/keyboard/shortcuts";

export type PaletteActionItem = {
  key: string;
  value: string;
  label: string;
  icon: string;
  shortcut?: ShortcutId;
};

export type NavigationItem = {
  path: string;
  value: string;
  label: string;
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

export const NAVIGATION_ITEMS: NavigationItem[] = [
  {
    path: "/control",
    value: "go to command center control sessions",
    label: "Command Center",
  },
  {
    path: "/projects/workspace",
    value: "go to projects workspace",
    label: "Workspace",
  },
  {
    path: "/settings/repositories",
    value: "go to repository settings sync github",
    label: "Repository settings",
  },
  {
    path: "/sandboxes",
    value: "go to sandboxes manage running previews",
    label: "Sandboxes",
  },
  {
    path: "/delivery",
    value: "go to delivery pull requests deploys",
    label: "Delivery",
  },
  { path: "/agents/roster", value: "go to agents roster", label: "Agents" },
  { path: "/agents/skills", value: "go to agent skills", label: "Skills" },
  { path: "/agents/rules", value: "go to agent rules", label: "Rules" },
  { path: "/agents/context", value: "go to agent memories", label: "Memories" },
  { path: "/assignments", value: "go to assignments", label: "Assignments" },
  {
    path: "/automations",
    value: "go to automations workflows flows triggers",
    label: "Automations",
  },
  {
    path: "/observability",
    value: "go to observability",
    label: "Observability",
  },
  { path: "/models/catalog", value: "go to models catalog", label: "Models" },
  {
    path: "/models/configuration",
    value: "go to model configuration primary fallback",
    label: "Model configuration",
  },
  {
    path: "/connections",
    value: "go to connections integrations mcp servers",
    label: "Connections",
  },
  { path: "/settings", value: "go to settings", label: "Settings" },
];
