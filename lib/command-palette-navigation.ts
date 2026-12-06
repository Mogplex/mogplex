import { APP_NAV_ITEM_DEFS, type AppNavItemId } from "@/lib/app-navigation";
import type { ShortcutId } from "@/lib/keyboard/shortcuts";

export type NavigationItem = {
  path: string;
  /** Search text; also the row's unique cmdk value. */
  value: string;
  label: string;
  /** The nav glyph the row draws: its own destination, or the section it sits under. */
  icon: AppNavItemId;
  shortcut?: ShortcutId;
};

/** Extra search words for each app navigation destination. */
const APP_NAV_KEYWORDS: Record<AppNavItemId, string> = {
  control: "control sessions",
  automations: "workflows flows triggers",
  sandboxes: "manage running previews",
  delivery: "pull requests deploys",
  observe: "observability runs",
  agents: "roster",
  models: "catalog",
  connections: "integrations mcp servers",
  settings: "",
};

/** Served only while `MOGPLEX_LEGACY_WORKSPACE` is on. */
const LEGACY_WORKSPACE_PATH = "/projects/workspace";

/** Destinations below the app navigation, which the sidebar does not list. */
const DEEPER_DESTINATIONS: NavigationItem[] = [
  {
    path: LEGACY_WORKSPACE_PATH,
    value: "go to projects workspace",
    label: "Workspace",
    icon: "control",
  },
  {
    path: "/settings/repositories",
    value: "go to repository settings sync github",
    label: "Repository settings",
    icon: "settings",
  },
  {
    path: "/agents/skills",
    value: "go to agent skills",
    label: "Skills",
    icon: "agents",
  },
  {
    path: "/agents/rules",
    value: "go to agent rules",
    label: "Rules",
    icon: "agents",
  },
  {
    path: "/agents/context",
    value: "go to agent memories",
    label: "Memories",
    icon: "agents",
  },
  {
    path: "/automations?view=assignments",
    value: "go to assignments",
    label: "Assignments",
    icon: "automations",
  },
  {
    path: "/models/configuration",
    value: "go to model configuration primary fallback",
    label: "Model configuration",
    icon: "models",
  },
];

/**
 * The palette's Navigate rows: every app navigation destination, derived
 * from `APP_NAV_ITEM_DEFS` so the two cannot drift, then deeper pages.
 */
export const NAVIGATION_ITEMS: NavigationItem[] = [
  ...APP_NAV_ITEM_DEFS.map((item) => ({
    path: item.path,
    label: item.label,
    icon: item.id,
    value:
      `go to ${item.label.toLowerCase()} ${APP_NAV_KEYWORDS[item.id]}`.trim(),
  })),
  ...DEEPER_DESTINATIONS,
];

/** Navigate rows, without the legacy Workspace entry unless its flag is on. */
export function getNavigationItems({
  legacyWorkspace,
}: {
  legacyWorkspace: boolean;
}): NavigationItem[] {
  if (legacyWorkspace) return NAVIGATION_ITEMS;
  return NAVIGATION_ITEMS.filter((item) => item.path !== LEGACY_WORKSPACE_PATH);
}
