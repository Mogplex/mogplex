"use client"
import { useMemo } from "react"
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import useSWR from "swr"
import { GitBranch, Server } from "iconoir-react"
import { useRepos } from "@/hooks/use-repos"
import { scopedHref } from "@/lib/scoped-href"
import { useSandboxStore } from "@/hooks/use-sandbox"
import { resolveSandboxUiState } from "@/lib/sandbox/ui-state"
import type { SandboxRecord } from "@/lib/types"
import { CONTROL_VIEW_EVENT } from "@/lib/control/utils"
import { useUser } from "@/hooks/use-user"
import { useIsMobile } from "@/hooks/use-mobile"
import { useSessionsStore } from "@/hooks/use-sessions"
import { useControlStatusStore } from "@/hooks/use-control-status"
import {
  buildStatusSegments,
  resolveSetupHint,
  sandboxRuntimeFromUiState,
  type StatusSegment,
  type StatusTone,
} from "@/lib/status-bar"
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet"

type ApprovalsResponse = { approvals?: unknown[]; hasMore?: boolean }

// Shares the SWR key with the Observability "Needs attention" approvals list,
// so resolving an approval there updates this count without another request.
const APPROVALS_KEY = "/api/flows/approvals"

async function fetchApprovals(url: string): Promise<ApprovalsResponse> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch ${url}`)
  return res.json() as Promise<ApprovalsResponse>
}

const DOT_CLASSES: Partial<Record<StatusTone, string>> = {
  ok: "text-accent-green",
  warn: "text-accent-amber",
  error: "text-accent-red",
}

const BAR_CLASSES =
  "app-statusbar flex min-h-8 items-center gap-4 overflow-x-auto border-t border-border bg-card px-3 pb-[env(safe-area-inset-bottom)] font-mono text-[11px] text-muted-foreground whitespace-nowrap"

function SegmentLabel({ segment }: { segment: StatusSegment }) {
  const dot = DOT_CLASSES[segment.tone]
  return (
    <>
      {segment.id === "context" ? (
        <GitBranch className="size-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      ) : null}
      {segment.id === "sandbox" ? (
        <Server className="size-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      ) : null}
      {dot ? <span aria-hidden="true" className={dot}>●</span> : null}
      <span className={segment.tone === "neutral" ? "truncate text-foreground" : "truncate"}>
        {segment.label}
      </span>
    </>
  )
}

function Segment({
  segment,
  scope,
  sandboxOpensPanel,
}: {
  segment: StatusSegment
  scope: string
  sandboxOpensPanel: boolean
}) {
  const className = "flex min-w-0 shrink-0 items-center gap-[5px]"
  if (segment.id === "sandbox" && sandboxOpensPanel) {
    return (
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(CONTROL_VIEW_EVENT))}
        className={`${className} hover:text-foreground`}
        title="Open sandboxes"
        data-status-segment={segment.id}
      >
        <SegmentLabel segment={segment} />
      </button>
    )
  }
  if (segment.id === "attention") {
    return (
      <Link
        href={`${scopedHref(scope, "/observability")}?view=attention`}
        className={`${className} hover:text-foreground`}
        data-status-segment={segment.id}
      >
        <SegmentLabel segment={segment} />
      </Link>
    )
  }
  return (
    <span className={className} data-status-segment={segment.id}>
      <SegmentLabel segment={segment} />
    </span>
  )
}

type RouteFlags = { control: boolean; workspace: boolean; sandboxes: boolean }

function routeFlags(scope: string | undefined, pathname: string): RouteFlags {
  if (!scope) return { control: false, workspace: false, sandboxes: false }
  const under = (path: string) => pathname.startsWith(scopedHref(scope, path))
  return {
    control: under("/control"),
    workspace: under("/projects/workspace"),
    sandboxes: under("/sandboxes"),
  }
}

function runtimeOf(record: SandboxRecord) {
  return sandboxRuntimeFromUiState(resolveSandboxUiState({ session: null, record }).kind)
}

function useSandboxCounts(sandboxesById: Record<string, SandboxRecord>) {
  return useMemo(() => {
    let running = 0
    let paused = 0
    for (const record of Object.values(sandboxesById)) {
      const state = runtimeOf(record)
      if (state === "running" || state === "starting") running += 1
      else if (state === "paused") paused += 1
    }
    return { running, paused }
  }, [sandboxesById])
}

function useApprovalAttention(userId: string | undefined) {
  const { data, error } = useSWR(userId ? APPROVALS_KEY : null, fetchApprovals, {
    shouldRetryOnError: false,
  })
  if (!data || error) return null
  return { count: data.approvals?.length ?? 0, hasMore: Boolean(data.hasMore) }
}

function githubActionLabelFor(user: ReturnType<typeof useUser>["user"]) {
  if (user?.github_primary_action) return user.github_primary_action.label
  if (!user || user.github_connected) return null
  return user.github_app_available ? "Install GitHub App" : "Connect GitHub"
}

function useStatusSegments(scope: string | undefined, pathname: string) {
  const route = routeFlags(scope, pathname)
  const { repos, isLoading: reposLoading } = useRepos()
  const { user } = useUser()
  const sandboxesById = useSandboxStore((state) => state.sandboxesById)
  const control = useControlStatusStore()
  const workspaceSession = useSessionsStore((s) =>
    route.workspace ? s.sessions.find((sess) => sess.id === s.activeSessionId) : undefined
  )
  const sandboxCounts = useSandboxCounts(sandboxesById)
  const attention = useApprovalAttention(user?.id)

  // Control publishes its selected session's context; the repository
  // workspace keeps it on the active pane session.
  const workspaceRepo = workspaceSession?.activeRepo ?? null
  const sandboxId = route.control ? control.sandboxId : (workspaceSession?.activeSandboxId ?? null)
  const sandbox = sandboxId ? sandboxesById[sandboxId] : undefined
  const context = route.control
    ? { repoFullName: control.repoFullName, branch: control.branch }
    : {
        repoFullName: workspaceRepo?.full_name ?? null,
        branch: sandbox?.working_branch ?? workspaceRepo?.default_branch ?? null,
      }

  const segments = buildStatusSegments({
    onControl: route.control || route.workspace,
    ...context,
    taskSandbox: sandbox ? runtimeOf(sandbox) : null,
    sandboxCounts,
    sandboxCountsLoaded: route.control || route.workspace || route.sandboxes,
    runningSessions: route.control ? control.runningSessions : null,
    realtime: route.control ? control.realtime : null,
    attention,
    setupHint: resolveSetupHint({
      reposLoading,
      repoCount: repos?.length ?? 0,
      githubActionLabel: githubActionLabelFor(user),
    }),
  })
  return { segments, isControlRoute: route.control }
}

/** Operational state for the current route: context, sandbox, sessions, and waiting work. */
export function StatusBar() {
  const isMobile = useIsMobile()
  const pathname = usePathname() || ""
  const { scope } = useParams<{ scope: string }>()
  const { segments, isControlRoute } = useStatusSegments(scope, pathname)

  if (isMobile && !isControlRoute) {
    const summary = segments[0]
    return (
      <Sheet>
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label={summary ? `Show status: ${summary.label}` : "Show status"}
            className={`${BAR_CLASSES} w-full justify-between text-left`}
          >
            {summary ? (
              <span className="flex min-w-0 items-center gap-[5px]">
                <SegmentLabel segment={summary} />
              </span>
            ) : <span />}
            {segments.length > 1 ? (
              <span className="shrink-0">+{segments.length - 1}</span>
            ) : null}
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className="max-h-[50vh]">
          <SheetTitle className="text-sm">Status</SheetTitle>
          <ul className="flex flex-col gap-3 pt-3 font-mono text-xs text-muted-foreground">
            {segments.map((segment) => (
              <li key={segment.id} className="flex min-w-0 items-center gap-[5px]">
                <Segment segment={segment} scope={scope} sandboxOpensPanel={false} />
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <div className={BAR_CLASSES}>
      {segments.map((segment) => (
        <Segment
          key={segment.id}
          segment={segment}
          scope={scope}
          sandboxOpensPanel={isControlRoute}
        />
      ))}
    </div>
  )
}
