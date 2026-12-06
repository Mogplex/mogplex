"use client"

import type { ReactNode } from "react"
import { Check, NavArrowDown, WarningCircle, WarningTriangle } from "iconoir-react"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { AutomationLifecycle } from "@/lib/flows/automation-list"
import { formatRunCostUsd } from "@/lib/flows/automation-list"
import { formatDuration } from "@/lib/flows/run-presentation"
import type { FlowSaveStatus } from "@/lib/flows/save-presentation"
import { flowSaveStateLabel } from "@/lib/flows/save-presentation"

export const LIFECYCLE_LABEL: Record<AutomationLifecycle, string> = {
  live: "Live",
  paused: "Paused",
  draft: "Draft",
}

/** The header's 24px pill chips: the version, the problems, Save. */
export const HEADER_CHIP_CLASS = "app-chip shrink-0"

/**
 * "v2 · Live ▾". The menu lists the versions this automation has published;
 * pass `content` to replace it (version diff and restore live elsewhere).
 */
export function EditorVersionMenu({
  versionNumber,
  lifecycle,
  hasUnpublishedChanges,
  content,
}: {
  versionNumber: number | null
  lifecycle: AutomationLifecycle
  hasUnpublishedChanges: boolean
  content?: ReactNode
}) {
  const label = versionNumber
    ? `v${versionNumber} · ${LIFECYCLE_LABEL[lifecycle]}`
    : LIFECYCLE_LABEL.draft
  const versions = versionNumber
    ? Array.from({ length: versionNumber }, (_, index) => versionNumber - index)
    : []

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="flow-version-menu"
        className={cn(HEADER_CHIP_CLASS, "hidden cursor-pointer text-[var(--text-2)] hover:text-[var(--text-1)] @4xl/flows:inline-flex")}
        aria-label={`Version: ${label}`}
      >
        {label}
        <NavArrowDown aria-hidden="true" className="size-3 text-[var(--text-3)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        {content ?? (
          <>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Versions</DropdownMenuLabel>
            {hasUnpublishedChanges || !versionNumber ? (
              <DropdownMenuItem disabled className="text-xs">
                Draft · {versionNumber ? "unpublished changes" : "not published yet"}
              </DropdownMenuItem>
            ) : null}
            {versions.length > 0 ? <DropdownMenuSeparator /> : null}
            {versions.map((version) => (
              <DropdownMenuItem
                key={version}
                disabled={version !== versionNumber}
                className="text-xs"
              >
                <span className="font-mono">v{version}</span>
                {version === versionNumber ? (
                  <>
                    <span className="text-muted-foreground">{LIFECYCLE_LABEL[lifecycle]}</span>
                    <Check aria-label="Current version" className="ml-auto size-3.5" />
                  </>
                ) : null}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** "Saved" / "Saving…" / "Unsaved", with a Save button while edits are local. */
export function EditorSaveState({
  saveStatus,
  dirty,
  saving,
  title,
  announcement,
  primaryModifierLabel,
  onPersist,
}: {
  saveStatus: FlowSaveStatus
  dirty: boolean
  saving: boolean
  title: string
  announcement: string | null
  primaryModifierLabel: string
  onPersist: () => void
}) {
  const label = flowSaveStateLabel(saveStatus, dirty)
  const settled = label === "Saved"
  return (
    <>
      <span
        role={saveStatus === "error" ? "alert" : "status"}
        data-testid="flow-save-status-live"
        className="sr-only"
      >
        {announcement}
      </span>
      <span
        data-testid="flow-save-status"
        title={title}
        className={cn(
          "hidden shrink-0 items-center gap-1.5 text-xs @3xl/flows:inline-flex",
          saveStatus === "error"
            ? "text-[var(--bad)]"
            : settled
              ? "text-[var(--text-3)]"
              : "text-[var(--warn)]",
        )}
      >
        {settled ? (
          <Check aria-hidden="true" className="size-3.5" />
        ) : (
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        )}
        <span className="sr-only @7xl/flows:not-sr-only">{label}</span>
      </span>
      {(dirty || saveStatus === "error") && !saving ? (
        <button
          type="button"
          onClick={onPersist}
          title={`Save (${primaryModifierLabel}S)`}
          className={cn(HEADER_CHIP_CLASS, "hidden hover:text-[var(--text-1)] @3xl/flows:inline-flex")}
        >
          Save
        </button>
      ) : null}
    </>
  )
}

/**
 * "~$0.18 / run · ~1m 12s", averaged over the recent finished runs; null
 * when there are none. The Run test button carries it in its tooltip.
 */
export function formatRunEstimate({ costUsd, durationMs }: { costUsd: number | null; durationMs: number | null }) {
  const parts = [
    costUsd === null ? null : `~${formatRunCostUsd(costUsd)} / run`,
    durationMs === null ? null : `~${formatDuration(Math.round(durationMs))}`,
  ].filter(Boolean)
  return parts.length === 0 ? null : parts.join(" · ")
}

/**
 * "0 problems" stays quiet; any problem adds a warning icon to the chip and
 * lists the draft's validation errors in a popover.
 */
export function EditorProblemsChip({ problems }: { problems: string[] }) {
  if (problems.length === 0) {
    return (
      <span
        data-testid="flow-problems"
        className={HEADER_CHIP_CLASS}
      >
        0 problems
      </span>
    )
  }
  const label = `${problems.length} problem${problems.length === 1 ? "" : "s"}`
  return (
    <Popover>
      <PopoverTrigger
        data-testid="flow-problems"
        className={cn(HEADER_CHIP_CLASS, "cursor-pointer text-[var(--text-2)] hover:text-[var(--text-1)]")}
      >
        <WarningCircle aria-hidden="true" className="size-3 text-[var(--warn)]" />
        {label}
        <NavArrowDown aria-hidden="true" className="size-3 text-[var(--text-3)]" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0" data-testid="flow-problems-list">
        <div className="border-b border-border px-3 py-2 text-xs font-medium text-foreground">
          {label} to fix before publishing
        </div>
        <ul className="max-h-72 overflow-y-auto py-1">
          {problems.map((problem, index) => (
            <li key={`${index}-${problem}`} className="flex gap-2 px-3 py-1.5 text-xs leading-5 text-foreground">
              <WarningTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-accent-amber" />
              <span>{problem}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
