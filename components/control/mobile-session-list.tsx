"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { SidebarExpand } from "iconoir-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useProjectSettingsDrawer } from "@/hooks/use-project-settings-drawer";
import { SessionList, type SessionListProps } from "./session-list";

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

/** The same list and action handlers as desktop, with phone-sized navigation. */
export function MobileSessionList(props: SessionListProps) {
  const open = useMobileSessionsDrawer(state => state.open);
  const setOpen = useMobileSessionsDrawer(state => state.setOpen);
  // Project settings opens beside this sheet, not inside it; step aside for it.
  const settingsOpen = useProjectSettingsDrawer(state => state.request !== null);
  useEffect(() => {
    if (settingsOpen) setOpen(false);
  }, [settingsOpen, setOpen]);
  useEffect(() => {
    // Match the md:hidden navigation breakpoint.
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [setOpen]);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" aria-label="Open sessions" className="grid size-10 shrink-0 place-items-center rounded-md text-ink-400 hover:bg-ink-800 hover:text-ink-100 md:hidden">
          <SidebarExpand className="size-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" style={{ width: 360 }} className="gap-0 border-ink-800 bg-ink-900 text-ink-100 md:hidden [&_.sheet-resizer]:hidden">
        <SheetHeader className="shrink-0">
          <SheetTitle className="text-ink-100">Sessions</SheetTitle>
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
