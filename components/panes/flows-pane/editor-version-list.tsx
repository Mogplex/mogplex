"use client"

import useSWR from "swr"
import { Check } from "iconoir-react"
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import type { FlowVersionSummary, FlowVersionsResponse } from "@/lib/flows/version-summary"

async function fetchVersions(url: string): Promise<FlowVersionsResponse> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load versions (${response.status})`)
  return response.json()
}

function shortDate(iso: string) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

/**
 * The versions menu under "v2 · Live ▾": the published versions, newest
 * first. Picking one draws its diff against the draft on the canvas.
 */
export function EditorVersionList({
  flowId,
  hasUnpublishedChanges,
  lifecycleLabel,
  blockedReason,
  activeVersionId,
  onSelectVersion,
}: {
  flowId: string
  hasUnpublishedChanges: boolean
  /** "Live" or "Paused", for the published version. */
  lifecycleLabel: string
  /** Set while something else (a pending patch) owns the canvas. */
  blockedReason: string | null
  activeVersionId: string | null
  onSelectVersion: (version: FlowVersionSummary) => void
}) {
  const { data, error, isLoading } = useSWR<FlowVersionsResponse>(`/api/flows/${flowId}/versions`, fetchVersions)
  const versions = data?.versions ?? []
  const liveId = data?.published_version_id ?? null

  return (
    <div data-testid="flow-version-list">
      <DropdownMenuLabel className="text-xs text-muted-foreground">Versions</DropdownMenuLabel>
      <DropdownMenuItem disabled className="text-xs">
        Draft · {hasUnpublishedChanges ? "unpublished changes" : liveId ? "same as live" : "not published yet"}
      </DropdownMenuItem>
      {versions.length > 0 || isLoading || error ? <DropdownMenuSeparator /> : null}
      {isLoading ? <DropdownMenuItem disabled className="text-xs">Loading versions…</DropdownMenuItem> : null}
      {error ? <DropdownMenuItem disabled className="text-xs text-accent-red">Could not load versions</DropdownMenuItem> : null}
      {versions.map((version) => (
        <DropdownMenuItem
          key={version.id}
          data-testid={`flow-version-${version.version_number}`}
          disabled={Boolean(blockedReason)}
          onSelect={() => onSelectVersion(version)}
          className="text-xs"
        >
          <span className="font-mono">v{version.version_number}</span>
          {version.id === liveId ? <span className="text-muted-foreground">{lifecycleLabel}</span> : null}
          <span className="ml-auto text-muted-foreground">{shortDate(version.created_at)}</span>
          {version.id === activeVersionId ? <Check aria-label="Showing this diff" className="size-3.5" /> : null}
        </DropdownMenuItem>
      ))}
      {versions.length > 0 ? (
        <div className="px-2 pt-1.5 pb-1 text-[11px] leading-4 text-muted-foreground">
          {blockedReason ?? "Pick a version to see how it differs from the draft."}
        </div>
      ) : null}
    </div>
  )
}
