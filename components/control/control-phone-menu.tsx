"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHoriz } from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ActionsMenuItems } from "./control-top-bar-actions-menu";
import { GitMenuItems } from "./control-top-bar-git-menu";
import { OpenMenuItems, SessionMenuItems, type SessionMenuItemsProps } from "./control-top-bar-items";
import { MENU_CLASS } from "./control-top-bar-menu";
import { keepFocusOnOpenedView } from "./task-tool-tabs";

type ActionsProps = Parameters<typeof ActionsMenuItems>[0];
type GitProps = Parameters<typeof GitMenuItems>[0];
type OpenProps = Parameters<typeof OpenMenuItems>[0];

/**
 * Below 1024 the session head steps aside for the 56px phone chrome, and its
 * menus fold into the `…` at the end of the view strip: the task tools first,
 * then Add action, Open and Commit & push as submenus, then the session rows.
 * Rendered into the strip's slot so the head keeps owning its dialogs.
 */
export function ControlPhoneMenu({ target, toolItems, actions, open, git, hasSession, session }: {
  target: HTMLElement;
  toolItems: ReactNode;
  actions: ActionsProps;
  open: OpenProps;
  git: GitProps;
  hasSession: boolean;
  session: SessionMenuItemsProps;
}) {
  return createPortal(
    <DropdownMenu onOpenChange={next => { if (next) void actions.commands.loadChecks(); }}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="More options" className="control-icon-btn"><MoreHoriz className="size-4" aria-hidden="true" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={MENU_CLASS} onCloseAutoFocus={keepFocusOnOpenedView}>
        {toolItems}
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Add action</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className={MENU_CLASS}><ActionsMenuItems {...actions} /></DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Open</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className={MENU_CLASS}><OpenMenuItems {...open} /></DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger disabled={!hasSession}>Commit &amp; push</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className={MENU_CLASS}><GitMenuItems {...git} /></DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <SessionMenuItems {...session} />
      </DropdownMenuContent>
    </DropdownMenu>,
    target
  );
}
