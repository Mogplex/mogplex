"use client";

import { useEffect, useId, useMemo, type ComponentProps } from "react";
import { create } from "zustand";
import { NavArrowRight, SidebarExpand } from "iconoir-react";
import { summarizeSessionList } from "@/lib/control/session-summary";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useProjectSettingsDrawer } from "@/hooks/use-project-settings-drawer";
import { SessionList, type SessionListProps } from "./session-list";
import { SessionStateMark } from "./session-state-mark";

/**
 * Open state lives outside the component: Control renders this drawer from
 * the loading/new-session view and again from the session view, and a drawer
 * opened while a remembered session is restoring must stay open across that
 * swap instead of resetting with the remount.
 */
const useMobileSessionsDrawer = create<{ open: boolean; setOpen: (open: boolean) => void }>(set => ({
  open: false,
  setOpen: open => set({ open }),
}));

/** Close the drawer when Control itself goes away. */
export function closeMobileSessionsDrawer() {
  useMobileSessionsDrawer.getState().setOpen(false);
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * The phone's Sessions row (board `cc-mlink`): opens the list, and says how
 * many sessions there are and how many need attention.
 */
function SessionsSummaryRow({ sessions, workingIds, loadState, ...trigger }: Pick<SessionListProps, "sessions" | "workingIds" | "loadState"> & ComponentProps<"button">) {
  const summary = useMemo(() => summarizeSessionList(sessions, workingIds ?? NO_IDS), [sessions, workingIds]);
  // An empty list only means "no sessions" once it has loaded without error.
  const label = sessions.length > 0 ? summary.label
    : loadState?.error ? "Sessions did not load"
      : loadState && !loadState.loaded ? "Loading sessions"
        : summary.label;
  const id = useId();
  // Spread first: the sheet trigger passes its handlers, ref and state attributes.
  return <button {...trigger} type="button" aria-label="Open sessions" aria-describedby={`${id}-sub ${id}-meta`} className="control-sessions-row control-phone-only">
    <SidebarExpand className="size-4 shrink-0" aria-hidden="true" />
    <span className="control-sessions-row-main">
      <span className="control-sessions-row-title">Sessions</span>
      <span id={`${id}-sub`} className="control-sessions-row-sub">{label}</span>
    </span>
    <span id={`${id}-meta`} className="control-sessions-row-meta">
      {summary.attention > 0 ? <><SessionStateMark status="needs_input" />{summary.attention} need attention</> : null}
      <NavArrowRight className="size-3.5" aria-hidden="true" />
    </span>
  </button>;
}

/**
 * The same list and action handlers as desktop, inside a 320px sheet below
 * 1024. `trigger="summary"` opens it from the Sessions row instead of an icon.
 */
export function MobileSessionList({ trigger = "icon", ...props }: SessionListProps & { trigger?: "icon" | "summary" }) {
  const open = useMobileSessionsDrawer(state => state.open);
  const setOpen = useMobileSessionsDrawer(state => state.setOpen);
  // Project settings opens beside this sheet, not inside it; step aside for it.
  const settingsOpen = useProjectSettingsDrawer(state => state.request !== null);
  useEffect(() => {
    if (settingsOpen) setOpen(false);
  }, [settingsOpen, setOpen]);
  useEffect(() => {
    // The rail takes over from 1024 up, matching the shell's phone breakpoint.
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [setOpen]);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger === "summary" ? <SessionsSummaryRow sessions={props.sessions} workingIds={props.workingIds} loadState={props.loadState} /> : <button type="button" aria-label="Open sessions" className="control-icon-btn control-phone-only size-9">
          <SidebarExpand className="size-5" aria-hidden="true" />
        </button>}
      </SheetTrigger>
      <SheetContent side="left" resizable={false} style={{ width: 320, maxWidth: "calc(100vw - 48px)" }} className="gap-0 bg-[var(--app-main)]">
        <SheetHeader className="shrink-0 px-4 py-3">
          <SheetTitle>Sessions</SheetTitle>
          <SheetDescription className="sr-only">Select a session or start a new one.</SheetDescription>
        </SheetHeader>
        <SessionList {...props} presentation="drawer"
          onSelect={id => { props.onSelect(id); setOpen(false); }}
          onNew={target => { props.onNew(target); setOpen(false); }}
          onSearch={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
