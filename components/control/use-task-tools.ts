"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

export type TaskTool =
  | "preview"
  | "changes"
  | "review"
  | "files"
  | "plan"
  | "artifacts"
  | "sandboxes"
  | "worktrees";
export type TaskDrawer = "commands" | "terminal" | "logs";
type ToolState = {
  tool: TaskTool | null;
  /** The person picked or closed a tool; until then the layout default applies. */
  chosen: boolean;
  /** The tool the panel reopens on after it was closed. */
  lastTool: TaskTool | null;
  drawer: TaskDrawer | null;
  terminalOpened: boolean;
  openedTools: TaskTool[];
  expanded: "tools" | "terminal" | null;
};
const EMPTY: ToolState = {
  tool: null,
  chosen: false,
  lastTool: null,
  drawer: null,
  terminalOpened: false,
  openedTools: [],
  expanded: null,
};
/** From 1024 up the panel opens on Changes beside the conversation. */
export const DEFAULT_DESKTOP_TOOL: TaskTool = "changes";
const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** From 1024 up. Server render and hydration assume the phone layout, so no panel flashes open there. */
export function useDesktopLayout() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false
  );
}

/**
 * The tool the panel shows: the person's choice, or Changes on a desktop
 * layout before they choose. Phones start on the conversation.
 */
export function resolveTaskTool(
  state: Pick<ToolState, "tool" | "chosen">,
  desktop: boolean
): TaskTool | null {
  if (state.chosen) return state.tool;
  return desktop ? DEFAULT_DESKTOP_TOOL : null;
}

/** View selection belongs to a conversation, independently of its running agent. */
export function useTaskTools(sessionId: string) {
  const [sessions, setSessions] = useState<Record<string, ToolState>>({});
  const desktop = useDesktopLayout();
  const state = sessions[sessionId] ?? EMPTY;
  const tool = resolveTaskTool(state, desktop);
  const openedTools =
    tool && !state.openedTools.includes(tool)
      ? [...state.openedTools, tool]
      : state.openedTools;
  const update = useCallback(
    (
      patch: Partial<ToolState> | ((previous: ToolState) => Partial<ToolState>)
    ) =>
      setSessions((current) => {
        const previous = current[sessionId] ?? EMPTY;
        return {
          ...current,
          [sessionId]: {
            ...previous,
            ...(typeof patch === "function" ? patch(previous) : patch),
          },
        };
      }),
    [sessionId]
  );
  const openTool = useCallback(
    (next: TaskTool) =>
      update((previous) => ({
        tool: next,
        chosen: true,
        lastTool: next,
        expanded: previous.expanded === "terminal" ? null : previous.expanded,
        openedTools: [...new Set([...previous.openedTools, next])],
      })),
    [update]
  );
  const closeTool = useCallback(
    () =>
      update((previous) => ({
        tool: null,
        chosen: true,
        expanded: previous.expanded === "tools" ? null : previous.expanded,
      })),
    [update]
  );
  const toggleTool = useCallback(
    (next: TaskTool) =>
      update((previous) => {
        const current = resolveTaskTool(previous, desktop);
        return {
          tool: current === next ? null : next,
          chosen: true,
          lastTool: next,
          expanded:
            current === next || previous.expanded === "terminal"
              ? null
              : previous.expanded,
          openedTools: [...new Set([...previous.openedTools, next])],
        };
      }),
    [update, desktop]
  );
  const reopenTool = useCallback(
    () => openTool(state.lastTool ?? DEFAULT_DESKTOP_TOOL),
    [openTool, state.lastTool]
  );
  const openDrawer = useCallback(
    (drawer: TaskDrawer) =>
      update((previous) => ({
        drawer,
        expanded: previous.expanded === "tools" ? null : previous.expanded,
        ...(drawer === "terminal" ? { terminalOpened: true } : {}),
      })),
    [update]
  );
  const closeDrawer = useCallback(
    () =>
      update((previous) => ({
        drawer: null,
        expanded: previous.expanded === "terminal" ? null : previous.expanded,
      })),
    [update]
  );
  const toggleDrawer = useCallback(
    () =>
      update((previous) => ({
        drawer: previous.drawer ? null : "terminal",
        expanded: null,
        terminalOpened: previous.terminalOpened || !previous.drawer,
      })),
    [update]
  );
  const toggleExpanded = useCallback(
    (pane: "tools" | "terminal") =>
      update((previous) => ({
        expanded: previous.expanded === pane ? null : pane,
      })),
    [update]
  );
  const restoreSize = useCallback(() => update({ expanded: null }), [update]);
  return {
    ...state,
    tool,
    openedTools,
    openTool,
    closeTool,
    toggleTool,
    reopenTool,
    openDrawer,
    closeDrawer,
    toggleDrawer,
    toggleExpanded,
    restoreSize,
  };
}
