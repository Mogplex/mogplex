"use client"

import Link from "next/link"
import { GitBranch, MoreHoriz } from "iconoir-react"
import { Chip } from "@/components/kit/controls"
import { DataCell, DataTableRow } from "@/components/kit/data-table"
import { StatusDot, type StatusTone } from "@/components/kit/status-dot"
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
  isSandboxUiRuntimeRunning,
  resolveSandboxUiState,
} from "@/lib/sandbox/ui-state"
import type { Repo, SandboxRecord } from "@/lib/types"

export const SANDBOX_COLUMNS = "14px minmax(0, 1fr) 96px minmax(0, 220px) 120px auto"

export function formatTimestamp(value?: string | null) {
  if (!value) return "Unknown"
  return new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export type SandboxRowActions = {
  openWorkspace: (sandbox: SandboxRecord) => void
  openHealth: (sandbox: SandboxRecord) => void
  stop: (sandbox: SandboxRecord) => void
  remove: (sandbox: SandboxRecord) => void
  observabilityHref: (sandbox: SandboxRecord) => string
}

/**
 * One sandbox as a 44px row: repository and branch over the sandbox id,
 * status, preview URL, last activity, and the actions. Open workspace,
 * Open preview and Delete stay in the row; health, observability and stop
 * sit behind the menu.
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
  const canStop = ["running", "creating", "installing"].includes(runtimeStatus ?? "")
  const booting = isSandboxUiBooting(uiState)
  const tone: StatusTone = isSandboxUiRuntimeRunning(uiState)
    ? "ok"
    : booting
      ? "info"
      : uiState.kind === "errored"
        ? "bad"
        : "neutral"
  // The workspace path matters only when the sandbox runs at a subdirectory.
  const sandboxPath = resolveSandboxRootDirectory(sandbox, repo)
  const repoName = repo?.full_name || sandbox.repo_id
  const statusLabel = launchFailed ? "Launch failed" : (runtimeStatus ?? "unknown")

  return (
    <DataTableRow data-testid={`sandbox-row-${sandbox.id}`}>
      <DataCell variant="lead">
        <StatusDot tone={tone} pulse={booting} />
      </DataCell>
      <DataCell variant="main" className="flex-col items-start gap-0">
        <span className="flex max-w-full items-center gap-1.5">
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
        </span>
        <span className="max-w-full truncate text-xs font-normal text-[var(--text-3)]">
          <span>{launchFailed ? "Sandbox was never created" : `Sandbox ${sandbox.sandbox_id}`}</span>
          {" · "}
          <span>Created {formatTimestamp(sandbox.created_at)}</span>
          {sandbox.billing_summary.project_id ? (
            <>
              {" · "}
              <span>Billing {sandbox.billing_summary.project_id}</span>
            </>
          ) : null}
        </span>
      </DataCell>
      <DataCell className="text-[var(--text-2)]">{statusLabel}</DataCell>
      <DataCell className={errorMessage ? "text-[var(--bad)]" : undefined} title={errorMessage ?? previewUrl ?? undefined}>
        {errorMessage ? (
          errorMessage
        ) : previewUrl ? (
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono hover:text-[var(--text-1)] hover:underline"
          >
            {previewUrl}
          </a>
        ) : booting ? (
          "No preview URL yet"
        ) : (
          "—"
        )}
      </DataCell>
      <DataCell>
        <span className="lg:hidden">Last active </span>
        {formatTimestamp(sandbox.last_active_at)}
      </DataCell>
      <DataCell className="flex items-center gap-1 overflow-visible lg:justify-self-end">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={launchFailed}
          onClick={() => actions.openWorkspace(sandbox)}
        >
          Open workspace
        </Button>
        {previewUrl ? (
          <Button asChild variant="ghost" size="sm">
            <a href={previewUrl} target="_blank" rel="noopener noreferrer">
              Open preview
            </a>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => actions.remove(sandbox)}
          disabled={deleting}
        >
          {deleting ? "Deleting…" : "Delete"}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Sandbox actions for ${repoName} ${sandbox.working_branch}`}>
              <MoreHoriz className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem disabled={launchFailed} onSelect={() => actions.openHealth(sandbox)}>
              Open health
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={actions.observabilityHref(sandbox)}>Observability</Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canStop || stopping}
              onSelect={() => actions.stop(sandbox)}
            >
              {stopping ? "Stopping…" : "Stop sandbox"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </DataCell>
    </DataTableRow>
  )
}
