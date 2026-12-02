"use client"

import type { ReactNode } from "react"
import { Check, NavArrowDown, WarningTriangle } from "iconoir-react"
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

/** Shared chrome for the header's small pill controls. */
export const HEADER_CHIP_CLASS =
  "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[3px] border border-border bg-secondary px-2 text-[11.5px] font-medium text-foreground"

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
        className={cn(HEADER_CHIP_CLASS, "hidden cursor-pointer hover:border-foreground/25 @4xl/flows:inline-flex")}
        aria-label={`Version: ${label}`}
      >
        {label}
        <NavArrowDown aria-hidden="true" className="size-3 text-muted-foreground" />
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
            ? "text-accent-red"
            : settled
              ? "text-muted-foreground"
              : "text-accent-amber",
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
          className="hidden h-6 shrink-0 rounded-[3px] border border-border px-2 text-[11px] text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground @3xl/flows:inline-flex @3xl/flows:items-center"
        >
          Save
        </button>
      ) : null}
    </>
  )
}

/** "~$0.18 / run · ~1m 12s", averaged over the recent finished runs. */
export function EditorRunEstimate({
  costUsd,
  durationMs,
}: {
  costUsd: number | null
  durationMs: number | null
}) {
  const parts = [
    costUsd === null ? null : `~${formatRunCostUsd(costUsd)} / run`,
    durationMs === null ? null : `~${formatDuration(Math.round(durationMs))}`,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return (
    <span
      data-testid="flow-run-estimate"
      title="Average of recent finished runs"
      className="hidden shrink-0 truncate text-xs text-muted-foreground @min-[85rem]/flows:inline"
    >
      {parts.join(" · ")}
    </span>
  )
}

/**
 * "0 problems" stays quiet; any problem turns the chip amber and lists the
 * draft's validation errors in a popover.
 */
export function EditorProblemsChip({ problems }: { problems: string[] }) {
  if (problems.length === 0) {
    return (
      <span
        data-testid="flow-problems"
        className={cn(HEADER_CHIP_CLASS, "bg-transparent font-normal text-muted-foreground")}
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
        className={cn(
          HEADER_CHIP_CLASS,
          "cursor-pointer border-accent-amber/30 bg-accent-amber/[0.08] text-accent-amber hover:border-accent-amber/50",
        )}
      >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-amber" />
        {label}
        <NavArrowDown aria-hidden="true" className="size-3" />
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
