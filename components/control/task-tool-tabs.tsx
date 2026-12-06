"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { MoreHoriz, SidebarCollapse } from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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

/**
 * Phone view strip under the session head: the sessions sheet trigger, a
 * Chat / Changes / Terminal segmented control and a menu with the other tools.
 * It shows only on the conversation; each tool view brings its own back control.
 */
export function TaskPhoneStrip({ tools, navigation, changedCount, artifactCount }: {
  tools: Tools; navigation?: ReactNode; changedCount: number; artifactCount: number;
}) {
  const chat = !tools.tool && !tools.drawer;
  // A view opened here hides the strip, so hand focus to the view's back control.
  const focusAfterOpen = useRef<string | null>(null);
  const picked = useRef(false);
  const open = (tool: TaskTool) => { focusAfterOpen.current = ".task-tools-back"; tools.closeDrawer(); tools.openTool(tool); };
  const openTerminal = () => { focusAfterOpen.current = ".task-terminal-back"; tools.openDrawer("terminal"); };
  useEffect(() => {
    const selector = focusAfterOpen.current;
    if (!selector) return;
    focusAfterOpen.current = null;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [tools.tool, tools.drawer]);
  const more: Array<{ id: TaskTool; label: string; count?: number }> = [
    { id: "preview", label: "Preview" }, { id: "review", label: "Review" }, { id: "files", label: "Files" },
    { id: "plan", label: "Plan" }, { id: "artifacts", label: "Artifacts", count: artifactCount },
  ];
  return <div className="task-phone-strip">
    {navigation}
    <div className="app-segmented task-phone-views" role="group" aria-label="Session view">
      <button type="button" className="app-seg" aria-pressed={chat} onClick={() => { tools.closeDrawer(); tools.closeTool(); }}>Chat</button>
      <button type="button" className="app-seg" aria-pressed={tools.tool === "changes"} onClick={() => open("changes")}>
        Changes{changedCount > 0 ? <span className="app-count">{changedCount}</span> : null}
      </button>
      <button type="button" className="app-seg" aria-pressed={Boolean(tools.drawer)} onClick={openTerminal}>Terminal</button>
    </div>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="More task tools" className="control-icon-btn size-9"><MoreHoriz className="size-4" aria-hidden="true" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={event => { if (picked.current) event.preventDefault(); picked.current = false; }}>
        {more.map(item => <DropdownMenuItem key={item.id} onSelect={() => { picked.current = true; open(item.id); }}>
          <span className="flex-1">{item.label}</span>{item.count ? <span className="app-count">{item.count}</span> : null}
        </DropdownMenuItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { picked.current = true; open("worktrees"); }}>Worktrees</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => { picked.current = true; open("sandboxes"); }}>Sandboxes</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>;
}
