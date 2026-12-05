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
import { OpenNewWindow } from "iconoir-react";
import { SettingsRow } from "@/components/kit/settings";
import { StatusDot } from "@/components/kit/status-dot";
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
  onConfirm,
}: {
  label: string;
  ariaLabel?: string;
  title: string;
  confirmLabel: string;
  /** What removal means for this set, including how to undo it. */
  description?: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={ariaLabel}
          disabled={disabled}
          className="text-[var(--bad)] hover:text-[var(--bad)]"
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
 * One repository in Settings → Repositories. Connected rows open project
 * settings or remove (after confirmation); removed rows restore at once.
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
  return (
    <SettingsRow
      as="li"
      lead={<StatusDot tone={removed ? "empty" : "ok"} />}
      label={
        <a
          href={`https://github.com/${repo.full_name}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${repo.full_name} on GitHub`}
          className="group inline-flex max-w-full items-center gap-1.5 hover:underline"
        >
          <span className="truncate">{label}</span>
          <OpenNewWindow
            aria-hidden="true"
            className="size-3 shrink-0 text-[var(--text-4)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </a>
      }
      description={label === repo.full_name ? undefined : repo.full_name}
      end={
        removed ? (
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
        ) : (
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
        )
      }
    />
  );
}
