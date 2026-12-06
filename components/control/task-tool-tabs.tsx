"use client";

import { useEffect, type ReactNode } from "react";
import { MoreHoriz, SidebarCollapse } from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TaskTool, useTaskTools } from "./use-task-tools";
import "./task-workspace.css";

type Tools = ReturnType<typeof useTaskTools>;

export const TOOL_TABS = [
  { id: "preview", label: "Preview" },
  { id: "changes", label: "Changes" },
  { id: "review", label: "Review" },
  { id: "files", label: "Files" },
  { id: "plan", label: "Plan" },
  { id: "artifacts", label: "Artifacts" },
] as const satisfies ReadonlyArray<{ id: TaskTool; label: string }>;

export const TOOL_TITLES: Record<TaskTool, string> = { preview: "Preview", changes: "Changes", review: "Review", files: "Files", plan: "Plan", artifacts: "Artifacts", sandboxes: "Sandboxes", worktrees: "Worktrees" };

/** The panel's tool tabs: one row of 28px tabs in its 40px head, scrolling when narrow. */
export function TaskToolTabs({ tools, counts }: { tools: Tools; counts: Partial<Record<TaskTool, number>> }) {
  const environment = tools.tool === "sandboxes" || tools.tool === "worktrees" ? tools.tool : null;
  return <div className="task-tool-tabs" role="group" aria-label="Tools">
    {TOOL_TABS.map(({ id, label }) => <button key={id} type="button" data-task-tool={id} aria-label={`Open ${label.toLowerCase()}`} aria-pressed={tools.tool === id} onClick={() => tools.openTool(id)} className="control-tool-tab">
      {label}{counts[id] ? <span className="app-count">{counts[id]}</span> : null}
    </button>)}
    {environment ? <span data-task-tool={environment} aria-current="true" className="control-tool-tab task-tool-current">{TOOL_TITLES[environment]}</span> : null}
  </div>;
}

/** Reopens the closed tool panel from the session head (desktop; phones use the view strip). */
export function TaskToolsToggle({ tools }: { tools: Tools }) {
  if (tools.tool) return null;
  return <button type="button" data-task-tools-toggle aria-label="Show task tools" title="Show task tools" onClick={tools.reopenTool} className="control-icon-btn task-desktop-only">
    <SidebarCollapse className="size-4 -scale-x-100" aria-hidden="true" />
  </button>;
}

// A view opened from the phone strip or its menu hides the strip, and the
// control that had focus with it; focus moves to the view's back control.
let pendingViewFocus: string | null = null;
function openView(tools: Tools, view: TaskTool | "terminal") {
  pendingViewFocus = view === "terminal" ? ".task-terminal-back" : ".task-tools-back";
  if (view === "terminal") { tools.openDrawer("terminal"); return; }
  tools.closeDrawer();
  tools.openTool(view);
}
function useViewFocusHandoff(tools: Tools) {
  useEffect(() => {
    const selector = pendingViewFocus;
    if (!selector) return;
    pendingViewFocus = null;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [tools.tool, tools.drawer]);
}
/**
 * `onCloseAutoFocus` for the phone menus. Any row that opens a view (a tool,
 * Open > Terminal, a preview) hides the strip and the menu's trigger with it,
 * so once the menu has closed, focus goes to the opened view's back control.
 * Rows that open no view leave the default: focus returns to the trigger.
 */
export function keepFocusOnOpenedView(event: Event) {
  // Closed panes stay mounted, inert and visibility-hidden, so a back control
  // counts only when it can take focus.
  const back = [...document.querySelectorAll<HTMLElement>(".task-tools-back, .task-terminal-back")]
    .find(element => !element.closest("[inert]") && element.checkVisibility({ visibilityProperty: true }));
  if (!back) return;
  event.preventDefault();
  back.focus();
}

/** The tools the phone view strip has no segment for, as menu rows. */
export function TaskToolMenuItems({ tools }: { tools: Tools }) {
  const items: Array<{ id: TaskTool; label: string }> = [
    { id: "preview", label: "Preview" }, { id: "review", label: "Review" }, { id: "files", label: "Files" },
    { id: "plan", label: "Plan" }, { id: "artifacts", label: "Artifacts" },
    { id: "worktrees", label: "Worktrees" }, { id: "sandboxes", label: "Sandboxes" },
  ];
  return <>
    {items.map(item => <DropdownMenuItem key={item.id} onSelect={() => openView(tools, item.id)}>{item.label}</DropdownMenuItem>)}
  </>;
}

/**
 * Phone view strip under the session head: the sessions sheet trigger, a
 * Chat / Changes / Terminal segmented control and a menu with the other tools.
 * It shows only on the conversation; each tool view brings its own back control.
 * With `menuSlot`, the session head renders the menu into the slot instead,
 * adding its own actions after the tools.
 */
export function TaskPhoneStrip({ tools, navigation, lanes, changedCount, menuSlot }: {
  tools: Tools; navigation?: ReactNode; changedCount: number; menuSlot?: (element: HTMLElement | null) => void;
  /** The parallel-lane chip, which the session head shows on desktop. */
  lanes?: ReactNode;
}) {
  const chat = !tools.tool && !tools.drawer;
  useViewFocusHandoff(tools);
  return <div className="task-phone-strip">
    {navigation}
    {lanes}
    <div className="app-segmented task-phone-views" role="group" aria-label="Session view">
      <button type="button" className="app-seg" aria-pressed={chat} onClick={() => { tools.closeDrawer(); tools.closeTool(); }}>Chat</button>
      <button type="button" className="app-seg" aria-pressed={tools.tool === "changes"} onClick={() => openView(tools, "changes")}>
        Changes{changedCount > 0 ? <span className="app-count">{changedCount}</span> : null}
      </button>
      <button type="button" className="app-seg" aria-pressed={Boolean(tools.drawer)} onClick={() => openView(tools, "terminal")}>Terminal</button>
    </div>
    {menuSlot ? <span ref={menuSlot} className="task-phone-more" /> : <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="More options" className="control-icon-btn"><MoreHoriz className="size-4" aria-hidden="true" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={keepFocusOnOpenedView}><TaskToolMenuItems tools={tools} /></DropdownMenuContent>
    </DropdownMenu>}
  </div>;
}
