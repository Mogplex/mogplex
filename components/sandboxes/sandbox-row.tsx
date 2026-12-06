"use client"

import Link from "next/link"
import { GitBranch, MoreHoriz, OpenNewWindow } from "iconoir-react"
import { Chip } from "@/components/kit/controls"
import { DataCell, DataTableRow } from "@/components/kit/data-table"
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { resolveSandboxRootDirectory } from "@/lib/repo-settings"
import {
  getSandboxUiPreviewUrl,
  getSandboxUiRuntimeStatus,
  isSandboxUiBooting,
  resolveSandboxUiState,
  type SandboxUiState,
} from "@/lib/sandbox/ui-state"
import type { Repo, SandboxRecord } from "@/lib/types"
import "./sandboxes.css"

/**
 * Runtime statuses that count as live or pending, in display order: they
 * make up the "Live + pending" filter, sort first, and can be stopped.
 */
export const ACTIVE_SANDBOX_STATUSES = ["running", "installing", "creating"] as const

/** Whether a runtime status is live or pending. */
export function isActiveSandboxStatus(status: string | null | undefined) {
  return (ACTIVE_SANDBOX_STATUSES as readonly string[]).includes(status ?? "")
}

/** Columns come from `sandboxes.css`, which drops Last active below 1280. */
export const SANDBOX_COLUMNS = "var(--sbx-cols)"

export function formatTimestamp(value?: string | null) {
  if (!value) return "Unknown"
  return new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/**
 * The board's glyph for a sandbox: a half ring while it runs, a dashed ring
 * while it boots, two bars when paused, a cross when it failed, and a dotted
 * ring once it has stopped.
 */
export function sandboxStatusIcon(state: SandboxUiState): StatusIconState {
  switch (state.kind) {
    case "live":
    case "starting":
    case "degraded":
      return "run"
    case "booting":
      return "queued"
    case "paused":
      return "paused"
    case "errored":
      return "fail"
    default:
      return "draft"
  }
}

export type SandboxRowActions = {
  openWorkspace: (sandbox: SandboxRecord) => void
  /** The workspace the row links to, or null when its repository is unknown. */
  workspaceHref: (sandbox: SandboxRecord) => string | null
  openHealth: (sandbox: SandboxRecord) => void
  stop: (sandbox: SandboxRecord) => void
  remove: (sandbox: SandboxRecord) => void
  observabilityHref: (sandbox: SandboxRecord) => string
}

/**
 * One sandbox as a 44px row, after the sandboxes board: status icon,
 * repository and branch, status, preview URL, last activity, then Open
 * preview, Observability and Delete. The row itself opens the workspace;
 * health and stop sit behind "…", which on a phone card holds every action.
 */
export function SandboxRow({
  sandbox,
  repo,
  actions,
  stopping,
  deleting,
}: {
  sandbox: SandboxRecord
  repo: Repo | undefined
  actions: SandboxRowActions
  stopping: boolean
  deleting: boolean
}) {
  const uiState = resolveSandboxUiState({ session: null, record: sandbox })
  const runtimeStatus = getSandboxUiRuntimeStatus(uiState)
  const previewUrl = getSandboxUiPreviewUrl(uiState)
  const launchFailed = runtimeStatus === "error" && sandbox.sandbox_id === "pending"
  const currentError = sandbox.error_summary.current_error
  const errorMessage =
    launchFailed && currentError?.toLowerCase().includes("git clone failed")
      ? "The repository could not be cloned for this launch."
      : currentError
  const canStop = isActiveSandboxStatus(runtimeStatus)
  // The workspace path matters only when the sandbox runs at a subdirectory.
  const sandboxPath = resolveSandboxRootDirectory(sandbox, repo)
  const repoName = repo?.full_name || sandbox.repo_id
  const statusLabel = launchFailed ? "Launch failed" : (runtimeStatus ?? "unknown")
  const href = launchFailed ? null : actions.workspaceHref(sandbox)
  const name = `${repoName} ${sandbox.working_branch}`
  const details = `${launchFailed ? "Sandbox was never created" : `Sandbox ${sandbox.sandbox_id}`} · Created ${formatTimestamp(sandbox.created_at)}${
    sandbox.billing_summary.project_id ? ` · Billing ${sandbox.billing_summary.project_id}` : ""
  }`

  return (
    <DataTableRow
      data-testid={`sandbox-row-${sandbox.id}`}
      link={
        href
          ? {
              href,
              linkLabel: `Open workspace for ${name}`,
              onClick: (event) => {
                // A modified click opens the URL in a new tab or window, as links do.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                actions.openWorkspace(sandbox)
              },
            }
          : undefined
      }
    >
      <DataCell variant="lead">
        {/* Decorative: the status text is visible beside it on rows and cards. */}
        <StatusIcon state={sandboxStatusIcon(uiState)} data-testid="sandbox-status" />
      </DataCell>
      <DataCell variant="main" title={details}>
        <span className="flex-none">{repoName}</span>
        <Chip className="min-w-0 max-w-[220px] font-mono">
          <GitBranch aria-hidden="true" className="size-3" />
          <span className="min-w-0 truncate">{sandbox.working_branch}</span>
        </Chip>
        {sandboxPath ? (
          <Chip className="hidden flex-none font-mono xl:inline-flex" title={`Workspace path: ${sandboxPath}`}>
            {sandboxPath}
          </Chip>
        ) : null}
      </DataCell>
      <DataCell className="text-[var(--text-2)]">{statusLabel}</DataCell>
      <DataCell className={errorMessage ? "sbx-url sbx-err" : "sbx-url"} title={errorMessage ?? previewUrl ?? undefined}>
        {errorMessage ?? (previewUrl ? <span className="font-mono">{previewUrl}</span> : isSandboxUiBooting(uiState) ? "No preview URL yet" : "—")}
      </DataCell>
      <DataCell className="sbx-time">
        <span className="lg:hidden">Last active </span>
        {formatTimestamp(sandbox.last_active_at)}
      </DataCell>
      <SandboxActionsCell
        sandbox={sandbox}
        name={name}
        previewUrl={previewUrl}
        canOpen={href !== null}
        launchFailed={launchFailed}
        canStop={canStop}
        stopping={stopping}
        deleting={deleting}
        actions={actions}
      />
    </DataTableRow>
  )
}

/**
 * Open preview, Observability and Delete as text buttons from 1024px, and
 * "…" for the workspace, health and stop. On a phone card "…" holds them all.
 */
function SandboxActionsCell({
  sandbox,
  name,
  previewUrl,
  canOpen,
  launchFailed,
  canStop,
  stopping,
  deleting,
  actions,
}: {
  sandbox: SandboxRecord
  name: string
  previewUrl: string | undefined
  canOpen: boolean
  launchFailed: boolean
  canStop: boolean
  stopping: boolean
  deleting: boolean
  actions: SandboxRowActions
}) {
  return (
    <DataCell variant="end" className="sbx-actions">
      {previewUrl ? (
        <Button asChild variant="ghost" size="sm" className="px-2 max-lg:hidden has-[>svg]:px-2">
          <a href={previewUrl} target="_blank" rel="noopener noreferrer">
            <OpenNewWindow aria-hidden="true" className="size-3.5" />
            Open preview
          </a>
        </Button>
      ) : null}
      <Button asChild variant="ghost" size="sm" className="px-2 max-lg:hidden has-[>svg]:px-2">
        <Link href={actions.observabilityHref(sandbox)}>Observability</Link>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="px-2 max-lg:hidden has-[>svg]:px-2"
        onClick={() => actions.remove(sandbox)}
        disabled={deleting}
      >
        {deleting ? "Deleting…" : "Delete"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Sandbox actions for ${name}`}>
            <MoreHoriz className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem disabled={!canOpen} onSelect={() => actions.openWorkspace(sandbox)}>
            Open workspace
          </DropdownMenuItem>
          {previewUrl ? (
            <DropdownMenuItem asChild className="lg:hidden">
              <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                Open preview
              </a>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem disabled={launchFailed} onSelect={() => actions.openHealth(sandbox)}>
            Open health
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="lg:hidden">
            <Link href={actions.observabilityHref(sandbox)}>Observability</Link>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canStop || stopping} onSelect={() => actions.stop(sandbox)}>
            {stopping ? "Stopping…" : "Stop sandbox"}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            className="lg:hidden"
            disabled={deleting}
            onSelect={() => actions.remove(sandbox)}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </DataCell>
  )
}
