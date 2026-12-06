"use client"

import { useActionDialog } from "@/components/action-dialog-provider";
import { toast } from "@/hooks/use-toast"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { RefreshDouble, Terminal } from "iconoir-react"
import { scopedHref } from "@/lib/scoped-href"
import { Button } from "@/components/ui/button"
import { SkeletonList } from "@/components/skeleton-list"
import { Page, PageHead } from "@/components/kit/page-head"
import { SearchField, Segmented, Toolbar } from "@/components/kit/controls"
import {
  DataTable,
  DataTableHead,
  DataTableHeadCell,
} from "@/components/kit/data-table"
import { EmptyState } from "@/components/kit/empty-state"
import {
  ACTIVE_SANDBOX_STATUSES,
  isActiveSandboxStatus,
  SANDBOX_COLUMNS,
  SandboxRow,
  type SandboxRowActions,
} from "@/components/sandboxes/sandbox-row"
import { useRepos } from "@/hooks/use-repos"
import { useSandboxStore, useSandboxSync } from "@/hooks/use-sandbox"
import { useSessionsStore } from "@/hooks/use-sessions"
import { resolveSandboxRootDirectory } from "@/lib/repo-settings"
import { buildRepoWorkspaceHref } from "@/lib/legacy-workspace"
import { useLegacyWorkspaceEnabled } from "@/components/legacy-workspace-provider"
import { buildSandboxObservabilityHref } from "@/lib/sandbox/navigation"
import {
  getSandboxUiRuntimeStatus,
  resolveSandboxUiState,
} from "@/lib/sandbox/ui-state"
import type { SandboxRecord } from "@/lib/types"

type StatusFilter = "active" | "all"
type LoadState = "loading" | "loaded" | "failed"

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "active", label: "Live + pending" },
  { value: "all", label: "All" },
]

/** Live and pending sandboxes first, in `ACTIVE_SANDBOX_STATUSES` order. */
function rankRuntimeStatus(value: string | null) {
  const index = (ACTIVE_SANDBOX_STATUSES as readonly string[]).indexOf(value ?? "")
  return index === -1 ? ACTIVE_SANDBOX_STATUSES.length : index
}

// Compare on a precomputed runtimeStatus so Array.sort does not re-run the
// resolver pipeline 2× per comparison (O(n log n) total) on large sandbox sets.
type RankedSandbox = { sandbox: SandboxRecord; runtimeStatus: string | null }

function compareRankedSandboxes(a: RankedSandbox, b: RankedSandbox) {
  const statusOrder =
    rankRuntimeStatus(a.runtimeStatus) - rankRuntimeStatus(b.runtimeStatus)
  if (statusOrder !== 0) return statusOrder

  return (
    new Date(b.sandbox.created_at).getTime() -
    new Date(a.sandbox.created_at).getTime()
  )
}

export default function SandboxManagementPage() {
  const { confirmAction } = useActionDialog();
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const { repos } = useRepos()
  const refresh = useSandboxStore((state) => state.refresh)
  const stopSandbox = useSandboxStore((state) => state.stop)
  const deleteSandbox = useSandboxStore((state) => state.deleteRecord)
  const sandboxesById = useSandboxStore((state) => state.sandboxesById)
  const openWorkspaceSession = useSessionsStore((state) => state.openWorkspaceSession)
  const legacyWorkspace = useLegacyWorkspaceEnabled()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active")
  const [search, setSearch] = useState("")
  const [stoppingId, setStoppingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  // The empty state is only true after a load succeeds; until then the
  // inventory is unknown.
  const [loadState, setLoadState] = useState<LoadState>("loading")

  useSandboxSync()

  const reload = useCallback(async () => {
    const ok = await refresh()
    setLoadState((current) => (ok || current === "loaded" ? "loaded" : "failed"))
  }, [refresh])

  useEffect(() => {
    void reload()
  }, [reload])

  const repoMap = useMemo(() => {
    return new Map(repos.map((repo) => [repo.id, repo]))
  }, [repos])

  // Search first, so each filter's count is what that filter would show.
  const searchedSandboxes = useMemo(() => {
    const query = search.trim().toLowerCase()
    return Object.values(sandboxesById)
      .map((sandbox) => ({
        sandbox,
        runtimeStatus: getSandboxUiRuntimeStatus(
          resolveSandboxUiState({ session: null, record: sandbox })
        ),
      }))
      .filter(({ sandbox, runtimeStatus }) => {
        if (!query) return true
        const repo = repoMap.get(sandbox.repo_id)
        const haystack = [
          repo?.full_name,
          sandbox.working_branch,
          sandbox.base_branch,
          runtimeStatus,
          sandbox.runtime_summary.preview_url,
          // Allow filtering monorepo sandboxes by their workspace path
          // so users can find e.g. all `apps/web` sandboxes at once.
          // null = explicit repo-root sandbox; .filter(Boolean) below
          // drops it from the haystack (correct: there's nothing to
          // type-match against for an explicit-repo-root row).
          resolveSandboxRootDirectory(sandbox, repo),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        return haystack.includes(query)
      })
      .sort(compareRankedSandboxes)
  }, [repoMap, sandboxesById, search])
  const activeSandboxes = useMemo(
    () => searchedSandboxes.filter(({ runtimeStatus }) => isActiveSandboxStatus(runtimeStatus)),
    [searchedSandboxes]
  )
  const filteredSandboxes = useMemo(
    () => (statusFilter === "active" ? activeSandboxes : searchedSandboxes).map(({ sandbox }) => sandbox),
    [activeSandboxes, searchedSandboxes, statusFilter]
  )
  const statusOptions = useMemo(
    () =>
      STATUS_OPTIONS.map((option) => ({
        ...option,
        label: (
          <>
            {option.label}{" "}
            <span className="app-count">
              {(option.value === "active" ? activeSandboxes : searchedSandboxes).length}
            </span>
          </>
        ),
      })),
    [activeSandboxes, searchedSandboxes]
  )

  const handleOpenWorkspace = useCallback((sandbox: SandboxRecord) => {
    const repo = repoMap.get(sandbox.repo_id)
    if (!repo) return

    if (legacyWorkspace) {
      openWorkspaceSession(repo, {
        sandboxId: sandbox.id,
        previewTab: "preview",
        focusPaneType: "preview",
      })
    }
    router.push(buildRepoWorkspaceHref(scope, { repoId: repo.id, sandboxId: sandbox.id }, legacyWorkspace))
  }, [legacyWorkspace, openWorkspaceSession, repoMap, router, scope])

  const workspaceHref = useCallback((sandbox: SandboxRecord) => {
    const repo = repoMap.get(sandbox.repo_id)
    return repo ? buildRepoWorkspaceHref(scope, { repoId: repo.id, sandboxId: sandbox.id }, legacyWorkspace) : null
  }, [legacyWorkspace, repoMap, scope])

  const handleStopSandbox = useCallback(async (sandbox: SandboxRecord) => {
    setStoppingId(sandbox.id)
    try {
      await stopSandbox(sandbox.id)
    } finally {
      setStoppingId(null)
    }
  }, [stopSandbox])

  const handleOpenHealth = useCallback((sandbox: SandboxRecord) => {
    const repo = repoMap.get(sandbox.repo_id)
    if (!repo) return

    if (legacyWorkspace) {
      openWorkspaceSession(repo, {
        sandboxId: sandbox.id,
        previewTab: "health",
        focusPaneType: "preview",
      })
    }
    router.push(buildRepoWorkspaceHref(scope, { repoId: repo.id, sandboxId: sandbox.id, health: true }, legacyWorkspace))
  }, [legacyWorkspace, openWorkspaceSession, repoMap, router, scope])

  const handleDeleteSandbox = useCallback(async (sandbox: SandboxRecord) => {
    const repo = repoMap.get(sandbox.repo_id)
    const path = resolveSandboxRootDirectory(sandbox, repo)
    const sandboxLabel = path
      ? `${sandbox.working_branch} (${path})`
      : sandbox.working_branch
    const recordOnly = sandbox.sandbox_id === "pending" && sandbox.runtime_summary.status === "error"
    const target = `${repo?.full_name || sandbox.repo_id} · ${sandboxLabel}`
    const confirmed = await confirmAction({
      title: recordOnly ? "Delete launch record?" : "Delete sandbox?",
      description: recordOnly
        ? `Remove the failed launch for ${target} from sandbox history.`
        : `Delete ${target} and its history record. Files stored only in this sandbox will be lost.`,
      actionLabel: recordOnly ? "Delete record" : "Delete sandbox",
    })
    if (!confirmed) return

    setDeletingId(sandbox.id)
    try {
      await deleteSandbox(sandbox.id)
    } catch (error) {
      toast({ title: "Could not delete sandbox", description: error instanceof Error ? error.message : undefined, variant: "destructive" })
    } finally {
      setDeletingId(null)
    }
  }, [confirmAction, deleteSandbox, repoMap])

  const rowActions: SandboxRowActions = useMemo(
    () => ({
      openWorkspace: handleOpenWorkspace,
      workspaceHref,
      openHealth: handleOpenHealth,
      stop: (sandbox) => void handleStopSandbox(sandbox),
      remove: (sandbox) => void handleDeleteSandbox(sandbox),
      observabilityHref: (sandbox) =>
        buildSandboxObservabilityHref({
          scope,
          repoId: sandbox.repo_id,
          sandboxRecordId: sandbox.id,
        }),
    }),
    [handleDeleteSandbox, handleOpenHealth, handleOpenWorkspace, handleStopSandbox, scope, workspaceHref]
  )

  return (
    <Page data-testid="sandboxes-page">
      <PageHead
        title="Sandboxes"
        description="Manage live sandboxes and review past launches."
        actions={
          <>
            <Button type="button" variant="ghost" onClick={() => void reload()}>
              <RefreshDouble aria-hidden="true" className="size-3.5" />
              Refresh
            </Button>
            <Button asChild variant="secondary">
              <Link href={scopedHref(scope, "/control")}>
                <Terminal aria-hidden="true" className="size-3.5" />
                Back to Command Center
              </Link>
            </Button>
          </>
        }
      />
      <Toolbar>
        <SearchField
          label="Search sandboxes"
          placeholder="Search repo, branch, or status..."
          value={search}
          onChange={setSearch}
          className="w-80"
        />
        <Segmented
          label="Sandbox filter"
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </Toolbar>

      {filteredSandboxes.length === 0 && loadState === "loading" ? (
        <SkeletonList label="Loading sandboxes" rowClassName="h-11 rounded-lg" />
      ) : filteredSandboxes.length === 0 && loadState === "failed" ? (
        <EmptyState
          role="alert"
          title="Could not load sandboxes."
          actions={
            <Button type="button" variant="secondary" size="sm" onClick={() => void reload()}>
              Try again
            </Button>
          }
        />
      ) : filteredSandboxes.length === 0 ? (
        <EmptyState title="No sandboxes match the current filters." />
      ) : (
        <DataTable columns={SANDBOX_COLUMNS} className="sbx-table">
          <DataTableHead>
            <DataTableHeadCell />
            <DataTableHeadCell>Repository</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
            <DataTableHeadCell>Preview</DataTableHeadCell>
            <DataTableHeadCell className="sbx-time">Last active</DataTableHeadCell>
            <DataTableHeadCell align="end">Actions</DataTableHeadCell>
          </DataTableHead>
          {filteredSandboxes.map((sandbox) => (
            <SandboxRow
              key={sandbox.id}
              sandbox={sandbox}
              repo={repoMap.get(sandbox.repo_id)}
              actions={rowActions}
              stopping={stoppingId === sandbox.id}
              deleting={deletingId === sandbox.id}
            />
          ))}
        </DataTable>
      )}
    </Page>
  )
}
