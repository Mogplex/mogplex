"use client";

import {
  forwardRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  Archive,
  ChatPlusIn,
  Key,
  MoreHoriz,
  Settings,
  Trash,
} from "iconoir-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { sessionDisplayTitle } from "@/lib/control/session-presentation";
import type { ControlSessionSummary } from "@/lib/control/session-types";

export type { NewSessionTarget } from "@/lib/control/session-project";

/** Opens the project settings drawer on a tab; absent for unlinked chats. */
export type OpenProjectSettings = (tab: "env" | "general") => void;

const ActionButton = forwardRef<
  HTMLButtonElement,
  { label: string } & ButtonHTMLAttributes<HTMLButtonElement>
>(({ label, onClick, ...props }, ref) => (
  <button
    {...props}
    ref={ref}
    type="button"
    aria-label={label}
    title={label}
    onClick={(event) => {
      event.stopPropagation();
      onClick?.(event);
    }}
    className="text-ink-400 hover:bg-ink-700 hover:text-ink-100 focus-visible:ring-ring grid size-7 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-2"
  >
    <MoreHoriz className="size-4" aria-hidden="true" />
  </button>
));
ActionButton.displayName = "ActionButton";

export function ProjectRowActions({
  children,
  projectName,
  onNew,
  onArchive,
  archiveDisabled,
  onOpenSettings,
}: {
  children: ReactNode;
  projectName: string;
  onNew: () => void;
  onArchive: () => void;
  archiveDisabled: boolean;
  onOpenSettings?: OpenProjectSettings;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="group flex min-w-0 items-center">
          {children}
          <ProjectActionButton projectName={projectName} onNew={onNew} onArchive={onArchive} archiveDisabled={archiveDisabled} onOpenSettings={onOpenSettings} />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent aria-label={`Actions for ${projectName}`}>
        <ContextMenuItem onSelect={onNew}>
          <ChatPlusIn aria-hidden="true" />
          New session
        </ContextMenuItem>
        {onOpenSettings ? (
          <>
            <ContextMenuItem onSelect={() => onOpenSettings("env")}>
              <Key aria-hidden="true" />
              Environment variables
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => onOpenSettings("general")}>
              <Settings aria-hidden="true" />
              Project settings
            </ContextMenuItem>
          </>
        ) : null}
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={onArchive} disabled={archiveDisabled}>
          <Archive aria-hidden="true" />
          Archive sessions
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function ProjectActionButton({
  projectName,
  onNew,
  onArchive,
  archiveDisabled,
  onOpenSettings,
}: {
  projectName: string;
  onNew: () => void;
  onArchive: () => void;
  archiveDisabled: boolean;
  onOpenSettings?: OpenProjectSettings;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ActionButton label={`Actions for ${projectName}`} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={`Actions for ${projectName}`}>
        <DropdownMenuItem onSelect={onNew}>
          <ChatPlusIn aria-hidden="true" />
          New session
        </DropdownMenuItem>
        {onOpenSettings ? (
          <>
            <DropdownMenuItem onSelect={() => onOpenSettings("env")}>
              <Key aria-hidden="true" />
              Environment variables
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenSettings("general")}>
              <Settings aria-hidden="true" />
              Project settings
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onArchive} disabled={archiveDisabled}>
          <Archive aria-hidden="true" />
          Archive sessions
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SessionRowActions({
  children,
  session,
  onDelete,
}: {
  children: ReactNode;
  session: ControlSessionSummary;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openConfirmation = () => {
    setDeleteError(null);
    setConfirmOpen(true);
  };

  const confirmDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const deleted = await onDelete(session.id);
    setDeleting(false);
    if (deleted) setConfirmOpen(false);
    else setDeleteError("The session could not be deleted. Try again.");
  };

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className="group flex min-w-0 items-center">
            {children}
            <SessionActionButton
              session={session}
              onDelete={openConfirmation}
            />
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent aria-label={`Actions for ${sessionDisplayTitle(session)}`}>
          <ContextMenuItem variant="destructive" onSelect={openConfirmation}>
            <Trash aria-hidden="true" />
            Delete session
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Delete ${sessionDisplayTitle(session)}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the session history. Repository work and
              running agents are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p role="alert" className="text-destructive text-sm">
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting…" : "Delete session"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function SessionActionButton({
  session,
  onDelete,
}: {
  session: ControlSessionSummary;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ActionButton label={`Actions for ${sessionDisplayTitle(session)}`} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={`Actions for ${sessionDisplayTitle(session)}`}>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash aria-hidden="true" />
          Delete session
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
