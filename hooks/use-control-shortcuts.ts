"use client";

import {
  adjacentSession,
  sessionAtPosition,
} from "@/lib/keyboard/session-navigation";
import { useShortcutListener } from "@/hooks/use-app-shortcuts";

/** The tool and drawer controls Control shortcuts drive (from `useTaskTools`). */
export type ControlShortcutTools = {
  expanded: "tools" | "terminal" | null;
  drawer: string | null;
  openTool: (tool: "changes" | "files" | "plan") => void;
  openDrawer: (drawer: "terminal") => void;
  closeDrawer: () => void;
  restoreSize: () => void;
};

/**
 * Session rows in the order the sidebar shows them (`SessionRow` renders
 * `data-control-session-id`). Rows inside collapsed groups or a hidden layout
 * have no box and are skipped. With no rows on screen, `fallback` is used.
 */
function visibleSessionIds(fallback: readonly string[]): readonly string[] {
  const rows = document.querySelectorAll<HTMLElement>(
    "[data-control-session-id]"
  );
  const ids: string[] = [];
  for (const row of rows) {
    const id = row.getAttribute("data-control-session-id");
    if (id && row.getClientRects().length > 0 && !ids.includes(id))
      ids.push(id);
  }
  return ids.length > 0 ? ids : fallback;
}

/** Command Center shortcuts. Mount once in the Control shell. */
export function useControlShortcuts({
  tools,
  sessionIds,
  selectedSessionId,
  onSelectSession,
  onNewSession,
}: {
  /** `null` while no task is open (the new-session view). */
  tools: ControlShortcutTools | null;
  /** Fallback order when the sidebar rows are not on screen. */
  sessionIds: readonly string[];
  selectedSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
}) {
  const withTools = (run: (current: ControlShortcutTools) => void) => {
    if (!tools) return false;
    run(tools);
  };
  const selectAt = (index: number) => {
    const id = sessionAtPosition(visibleSessionIds(sessionIds), index);
    if (!id) return false;
    if (id !== selectedSessionId) onSelectSession(id);
  };
  // ⌘[ / ⌘] are browser Back/Forward. Always consume them in Command Center,
  // including at either end of the list, so they never leave the page.
  const step = (delta: -1 | 1) => {
    const ids = visibleSessionIds(sessionIds);
    const id = adjacentSession(ids, selectedSessionId, delta);
    if (id && id !== selectedSessionId) onSelectSession(id);
  };

  useShortcutListener(
    "control",
    {
      "control-new-session": () => onNewSession(),
      "control-toggle-terminal": () =>
        withTools((t) =>
          t.drawer === "terminal" ? t.closeDrawer() : t.openDrawer("terminal")
        ),
      "control-open-changes": () => withTools((t) => t.openTool("changes")),
      "control-open-files": () => withTools((t) => t.openTool("files")),
      "control-open-plan": () => withTools((t) => t.openTool("plan")),
      "control-jump-session": (match) => selectAt(match.index),
      "control-previous-session": () => step(-1),
      "control-next-session": () => step(1),
      "control-dismiss": () => {
        if (!tools) return false;
        if (tools.expanded) {
          tools.restoreSize();
          return;
        }
        if (!tools.drawer) return false;
        tools.closeDrawer();
      },
    },
    { ignoreInOverlays: true }
  );
}
