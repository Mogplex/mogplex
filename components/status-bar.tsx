"use client"
import { useEffect, useMemo, useState, type ComponentProps } from "react"
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import useSWR from "swr"
import { useShallow } from "zustand/react/shallow"
import { GitBranch, NavArrowRight, Server } from "iconoir-react"
import { useRepos } from "@/hooks/use-repos"
import { scopedHref } from "@/lib/scoped-href"
import { useSandboxStore } from "@/hooks/use-sandbox"
import { resolveSandboxUiState } from "@/lib/sandbox/ui-state"
import type { SandboxRecord } from "@/lib/types"
import { CONTROL_VIEW_EVENT } from "@/lib/control/utils"
import {
  fetchPendingApprovals,
  PENDING_APPROVALS_KEY,
} from "@/lib/flows/approvals-client"
import { useUser } from "@/hooks/use-user"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { useShellChrome } from "@/hooks/use-shell-chrome"
import { useSessionsStore } from "@/hooks/use-sessions"
import { useControlStatusStore } from "@/hooks/use-control-status"
import { selectWorkspaceStatus } from "@/hooks/status-bar-workspace"
import {
  buildStatusSegments,
  resolveSetupHint,
  sandboxRuntimeFromUiState,
  statusGlyphFor,
  summarizeStatus,
  type StatusSegment,
} from "@/lib/status-bar"
import { StatusIcon } from "@/components/kit/status-icon"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet"

const BAR_CLASSES = "app-statusbar pb-[env(safe-area-inset-bottom)]"

function SegmentLabel({ segment }: { segment: StatusSegment }) {
  const glyph = statusGlyphFor(segment)
  return (
    <>
      {segment.id === "context" ? (
        <GitBranch className="size-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      ) : null}
      {glyph ? <StatusIcon state={glyph} className="size-3" /> : null}
      <span className={segment.tone === "neutral" ? "truncate text-foreground" : "truncate"}>
        {segment.label}
      </span>
    </>
  )
}

const SEGMENT_CLASSES = "flex h-full min-w-0 shrink-0 items-center gap-1.5"

const SANDBOXES_CLASSES = `${SEGMENT_CLASSES} sticky right-0 ml-auto self-stretch bg-background pr-2 pl-3 transition-colors hover:text-foreground`

const sandboxesLabel = (
  <>
    <Server className="size-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
    <span>Sandboxes</span>
  </>
)

/**
 * Sandboxes, pinned to the bar's right edge so it stays reachable when narrow
 * screens scroll the segments sideways (and the last row of the phone sheet).
 * In Command Center it opens the Sandboxes view in place; elsewhere it goes to
 * the Sandboxes page. Extra props reach the element so `SheetClose` can wrap it.
 */
function SandboxesButton({
  scope,
  inControl,
  className = SANDBOXES_CLASSES,
  onClick,
  ...props
}: {
  scope: string
  inControl: boolean
  className?: string
} & Omit<ComponentProps<"button">, "children" | "className">) {
  if (!inControl) {
    return (
      <Link
        href={scopedHref(scope, "/sandboxes")}
        className={className}
        onClick={onClick as ComponentProps<typeof Link>["onClick"]}
      >
        {sandboxesLabel}
      </Link>
    )
  }
  return (
    <button
      type="button"
      {...props}
      onClick={(event) => {
        onClick?.(event)
        window.dispatchEvent(new Event(CONTROL_VIEW_EVENT))
      }}
      className={className}
    >
      {sandboxesLabel}
    </button>
  )
}

function Segment({ segment, scope }: { segment: StatusSegment; scope: string }) {
  const className = SEGMENT_CLASSES
  if (segment.id === "attention") {
    return (
      <Link
        href={`${scopedHref(scope, "/observability")}?view=attention`}
        className={`${className} transition-colors hover:text-foreground`}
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
  return sandboxRuntimeFromUiState(resolveSandboxUiState({ session: null, record }))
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

/**
 * Loads the sandbox list for the bar on routes whose page does not, once per
 * navigation (no realtime stream: the count only needs to be current when the
 * route opens). True once a load has succeeded; a failed load leaves the count
 * unknown rather than "none running".
 */
function useBarSandboxList(enabled: boolean, userId: string | undefined, pathname: string) {
  const refresh = useSandboxStore((state) => state.refresh)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!enabled || !userId) return
    let active = true
    void refresh().then((ok) => {
      if (active && ok) setLoaded(true)
    })
    return () => {
      active = false
    }
  }, [enabled, userId, pathname, refresh])
  return loaded
}

function useApprovalAttention(userId: string | undefined) {
  const { data, error } = useSWR(
    userId ? PENDING_APPROVALS_KEY : null,
    fetchPendingApprovals,
    { shouldRetryOnError: false }
  )
  if (!data || error) return null
  return { count: data.approvals.length, hasMore: Boolean(data.hasMore) }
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
  // Command Center, the workspace and the Sandboxes page sync the list
  // themselves (useSandboxSync); every other route lets the bar load it, so
  // the count is real app-wide.
  const routeSyncsSandboxes = route.control || route.workspace || route.sandboxes
  const barListLoaded = useBarSandboxList(!routeSyncsSandboxes, user?.id, pathname)
  const sandboxCounts = useSandboxCounts(sandboxesById)
  const attention = useApprovalAttention(user?.id)
  // The repository workspace resolves its sandbox branch-aware, including
  // launches that have no record yet.
  const workspace = useSandboxStore(
    useShallow((state) => selectWorkspaceStatus(state, workspaceSession))
  )

  // Control publishes its selected session's context.
  const controlSandbox = control.sandboxId ? sandboxesById[control.sandboxId] : undefined
  const context = route.control
    ? {
        repoFullName: control.repoFullName,
        branch: control.branch,
        taskSandbox: controlSandbox ? runtimeOf(controlSandbox) : null,
      }
    : workspace

  const segments = buildStatusSegments({
    onControl: route.control || route.workspace,
    ...context,
    sandboxCounts,
    sandboxCountsLoaded: routeSyncsSandboxes || barListLoaded,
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
  const isMobile = useIsCompactShell()
  const pathname = usePathname() || ""
  const { scope } = useParams<{ scope: string }>()
  const { segments, isControlRoute } = useStatusSegments(scope, pathname)
  const phoneHidden = useShellChrome((state) => state.phoneStatusBarHidden)

  // Below 1024 every route, Command Center included, shows one summary row
  // that opens the full list.
  if (isMobile) {
    // A page may opt out on phones (usePhoneStatusBarOptOut).
    if (phoneHidden) return null
    const summary = summarizeStatus(segments)
    return (
      <Sheet>
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label={`Show status: ${summary.label}`}
            className={`${BAR_CLASSES} app-statusbar-summary w-full text-left`}
          >
            {summary.glyph ? (
              <StatusIcon state={summary.glyph} className="size-3" />
            ) : null}
            <span className="min-w-0 truncate">{summary.label}</span>
            <NavArrowRight
              aria-hidden="true"
              className="text-muted-foreground ml-auto size-3.5 shrink-0"
            />
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className="max-h-[50vh] p-4">
          <SheetTitle className="text-sm">Status</SheetTitle>
          <ul className="text-muted-foreground flex flex-col gap-3 pt-3 font-mono text-xs">
            {segments.map((segment) => (
              <li key={segment.id} className="flex min-w-0 items-center gap-[5px]">
                <Segment segment={segment} scope={scope} />
              </li>
            ))}
            <li className="flex min-w-0 items-center">
              <SheetClose asChild>
                <SandboxesButton
                  scope={scope}
                  inControl={isControlRoute}
                  className={`${SEGMENT_CLASSES} transition-colors hover:text-foreground`}
                />
              </SheetClose>
            </li>
          </ul>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <div className={BAR_CLASSES}>
      {segments.map((segment) => (
        <Segment key={segment.id} segment={segment} scope={scope} />
      ))}
      <SandboxesButton scope={scope} inControl={isControlRoute} />
    </div>
  )
}
