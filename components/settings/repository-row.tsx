"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { GitBranch, OpenNewWindow } from "iconoir-react";
import { SettingsRow } from "@/components/kit/settings";
import { Button } from "@/components/ui/button";
import type { Repo } from "@/lib/types";

/** Remove button that asks before hiding repositories from Mogplex. */
export function ConfirmRemoveButton({
  label,
  ariaLabel,
  title,
  confirmLabel,
  description = "Removed repositories disappear from Command Center and project pickers. Nothing changes on GitHub, and you can restore them from Show removed.",
  disabled,
  variant = "ghost",
  onConfirm,
}: {
  label: string;
  ariaLabel?: string;
  title: string;
  confirmLabel: string;
  /** What removal means for this set, including how to undo it. */
  description?: string;
  disabled?: boolean;
  /** The trigger is neutral; the dialog's confirm button carries the danger tone. */
  variant?: "ghost" | "secondary";
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size="sm"
          aria-label={ariaLabel}
          disabled={disabled}
        >
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * One repository in Settings → Repositories: a one-line 44px row with the
 * name (opening GitHub), the default branch, and Settings / Remove. Removed
 * rows show the full name dimmed and restore at once.
 */
export function RepositoryRow({
  repo,
  label = repo.full_name,
  pending,
  onToggle,
  onOpenSettings,
}: {
  repo: Repo;
  /** Text shown for the repository; grouped rows show the short name. */
  label?: string;
  pending: boolean;
  onToggle: (repo: Repo) => void;
  onOpenSettings: (repo: Repo) => void;
}) {
  const removed = Boolean(repo.is_hidden);
  const name = (
    <a
      href={`https://github.com/${repo.full_name}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${repo.full_name} on GitHub`}
      className={
        removed
          ? "set-repos-name set-repos-name--removed"
          : "set-repos-name"
      }
    >
      <span className="truncate">{label}</span>
      <OpenNewWindow aria-hidden="true" className="set-repos-name-icon" />
    </a>
  );
  if (removed) {
    return (
      <SettingsRow
        as="li"
        nowrap
        label={name}
        end={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Restore ${repo.full_name}`}
            disabled={pending}
            onClick={() => onToggle(repo)}
          >
            Restore
          </Button>
        }
      />
    );
  }
  return (
    <SettingsRow
      as="li"
      nowrap
      label={name}
      meta={
        repo.default_branch ? (
          <span className="set-repos-branch" title="Default branch">
            <GitBranch aria-hidden="true" />
            <span className="truncate">{repo.default_branch}</span>
          </span>
        ) : undefined
      }
      end={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Settings for ${repo.full_name}`}
            onClick={() => onOpenSettings(repo)}
          >
            Settings
          </Button>
          <ConfirmRemoveButton
            label="Remove"
            ariaLabel={`Remove ${repo.full_name}`}
            title={`Remove ${repo.full_name}?`}
            confirmLabel="Remove repository"
            disabled={pending}
            onConfirm={() => onToggle(repo)}
          />
        </>
      }
    />
  );
}
