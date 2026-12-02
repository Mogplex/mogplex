"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { motion } from "motion/react";
import {
  Archive,
  NavArrowRight,
  Plus,
  Search,
  SidebarCollapse,
  SidebarExpand,
} from "iconoir-react";
import { useCommandPalette } from "@/components/command-palette-provider";
import {
  assignProjectColors,
  groupSessionsByProject,
  UNLINKED_SESSION_DESCRIPTION,
  type SessionGroup,
} from "@/lib/control/session-groups";
import {
  matchesSessionFilter,
  sessionDisplayTitle,
  sessionState,
  sortByAttention,
  type SessionFilter,
  type SessionStatePresentation,
} from "@/lib/control/session-presentation";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import type { Repo } from "@/lib/types";
import { RepoProjectMark } from "@/components/project-mark";
import { usePanelWidth } from "@/hooks/use-panel-width";
import {
  ProjectRowActions,
  type NewSessionTarget,
  type OpenProjectSettings,
} from "./session-list-actions";
import { SessionRow } from "./session-list-row";
import { SessionItems, sessionItemCount } from "./parallel/lane-group-row";
import { SessionListFilters } from "./session-list-filters";
import type { ProjectSettingsTab } from "@/components/project-settings/project-settings-drawer";
import { useProjectSettingsDrawer } from "@/hooks/use-project-settings-drawer";
import { SessionListOptions, type SessionGrouping, type SessionSort } from "./session-list-options";
import { SessionArchiveList } from "./session-archive-list";
import type { SessionArchiveControls } from "./use-session-archive";
import { resolveSessionListState } from "@/lib/control/session-list-state";
import { useWorkspaceTransition } from "./workspace-motion";

export type SessionLoadState = { loaded: boolean; error: string | null; onRetry: () => void };

export type { ControlSessionSummary } from "@/lib/control/session-types";
export type SessionListProps = ComponentProps<typeof SessionList>;

type SortMode = SessionSort;

const COLLAPSED_KEY = "mogplex.sessionList.collapsed";
const WIDTH_KEY = "mogplex.sessionList.width";
const SORT_KEY = "mogplex.sessionList.sort";
const GROUPING_KEY = "mogplex.sessionList.grouping";
const DEFAULT_WIDTH = 288;
const MIN_WIDTH = 220;
const MAX_WIDTH = 320;
const MAX_VISIBLE_SESSIONS = 5;
const EMPTY_WORKING_IDS: ReadonlySet<string> = new Set();

type StateOf = (session: ControlSessionSummary) => SessionStatePresentation | null;

const byDisplayTitle = (a: ControlSessionSummary, b: ControlSessionSummary) =>
  sessionDisplayTitle(a).localeCompare(sessionDisplayTitle(b));

/** Applies the sort mode, then lifts sessions waiting on the operator. */
function sortGroups(
  groups: SessionGroup<ControlSessionSummary>[],
  mode: SortMode,
  stateOf: StateOf
): SessionGroup<ControlSessionSummary>[] {
  const sorted = groups.map((group) => ({
    ...group,
    sessions: sortByAttention(
      mode === "alpha" ? [...group.sessions].sort(byDisplayTitle) : group.sessions,
      stateOf
    ),
  }));
  if (mode === "recent") return sorted;
  return sorted.sort((a, b) => {
    // Unlinked always trails named projects, matching the recent ordering.
    if (a.project === null) return 1;
    if (b.project === null) return -1;
    return a.name.localeCompare(b.name);
  });
}

function ProjectGroupSection({
  group,
  colorClass,
  repo,
  selectedId,
  workingIds,
  stateOf,
  filter,
  onSelect,
  onNew,
  onDelete,
  archive,
  onOpenSettings,
}: {
  group: SessionGroup<ControlSessionSummary>;
  colorClass: string;
  /** The project's repo, for its saved colour and icon. */
  repo?: Repo;
  selectedId: string | null;
  workingIds: ReadonlySet<string>;
  stateOf: StateOf;
  filter: SessionFilter;
  onSelect: (id: string) => void;
  onNew: (target: NewSessionTarget) => void;
  onDelete: (id: string) => Promise<boolean>;
  archive: SessionArchiveControls;
  onOpenSettings: (repoId: string, tab: ProjectSettingsTab) => void;
}) {
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  // Project actions keep covering every session in the project.
  const matching = group.sessions.filter((session) =>
    matchesSessionFilter(stateOf(session), filter)
  );
  const hiddenCount = sessionItemCount(matching) - MAX_VISIBLE_SESSIONS;
  const newSessionTarget = {
    project: group.project,
    repoId:
      group.sessions.find((session) => session.repo_id)?.repo_id ?? null,
  };
  const { repoId } = newSessionTarget;
  const openSettings: OpenProjectSettings | undefined = repoId
    ? (tab) => onOpenSettings(repoId, tab)
    : undefined;
  if (matching.length === 0 && filter !== "all") return null;

  return (
    <motion.div layout="position" className="mt-1">
      <ProjectRowActions
        projectName={group.name}
        onNew={() => onNew(newSessionTarget)}
        onArchive={() => void archive.archive(group.sessions)}
        archiveDisabled={archive.busy || group.sessions.every(session => workingIds.has(session.id))}
        onOpenSettings={openSettings}
      >
        <button
          type="button"
          aria-expanded={open}
          title={group.project === null ? UNLINKED_SESSION_DESCRIPTION : undefined}
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-ink-200 transition-colors hover:bg-ink-800"
        >
          <NavArrowRight className={`size-3 shrink-0 text-ink-400 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
          <RepoProjectMark repo={repo} fallbackClass={colorClass} />
          <span className="min-w-0 truncate font-medium">{group.name}</span>
          <span className="ml-auto shrink-0 text-xs text-ink-400">
            {matching.length}
          </span>
        </button>
      </ProjectRowActions>
      {open ? (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="ml-6 space-y-px">
          <SessionItems sessions={matching} selectedId={selectedId} limit={showAll ? undefined : MAX_VISIBLE_SESSIONS} renderSession={(session) => (
            <SessionRow
              key={session.id}
              session={session}
              state={stateOf(session)}
              selected={session.id === selectedId}
              onSelect={onSelect}
              onDelete={onDelete}
            />
          )} />
          {hiddenCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowAll((current) => !current)}
              className="w-full rounded-md px-2 py-1.5 text-left text-[13px] text-ink-400 transition-colors hover:bg-ink-800 hover:text-ink-200"
            >
              {showAll ? "Show less" : "Show more"}
            </button>
          ) : null}
        </motion.div>
      ) : null}
    </motion.div>
  );
}

/**
 * Secondary sidebar: sessions grouped under collapsible project sections,
 * with palette search, sort toggle, drag resize, and double-click collapse
 * to an icon rail. Width and collapse persist to localStorage.
 */
export function SessionList({
  sessions,
  selectedId,
  workingIds = EMPTY_WORKING_IDS,
  onSelect,
  onNew,
  onDelete,
  archive,
  loadState,
  presentation = "sidebar",
  onSearch,
  repos,
}: {
  sessions: ControlSessionSummary[];
  /** Connected repos, so project sections show their saved colour and icon. */
  repos?: Repo[];
  selectedId: string | null;
  /** Sessions streaming a reply in this tab; they show as running. */
  workingIds?: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onNew: (target?: NewSessionTarget) => void;
  onDelete: (id: string) => Promise<boolean>;
  archive: SessionArchiveControls;
  loadState?: SessionLoadState;
  presentation?: "sidebar" | "drawer";
  onSearch?: () => void;
}) {
  const listState = resolveSessionListState({ loaded: loadState?.loaded ?? true, error: loadState?.error ?? null, count: sessions.length });
  const { open: openCommandPalette } = useCommandPalette();
  const [collapsed, setCollapsed] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [grouping, setGrouping] = useState<SessionGrouping>("project");
  const [filter, setFilter] = useState<SessionFilter>("all");
  const openProjectSettings = useProjectSettingsDrawer((state) => state.open);
  const { width, resizing, panelRef, resizerProps } = usePanelWidth({
    storageKey: WIDTH_KEY,
    defaultWidth: DEFAULT_WIDTH,
    minWidth: MIN_WIDTH,
    maxWidth: MAX_WIDTH,
    handle: "right",
  });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "true");
      const storedSort = window.localStorage.getItem(SORT_KEY);
      if (storedSort === "recent" || storedSort === "alpha") {
        setSortMode(storedSort);
      }
      if (window.localStorage.getItem(GROUPING_KEY) === "list") setGrouping("list");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const states = useMemo(
    () => new Map(sessions.map((session) => [session.id, sessionState(session, workingIds.has(session.id))])),
    [sessions, workingIds]
  );
  const stateOf = useCallback<StateOf>((session) => states.get(session.id) ?? null, [states]);
  const filterCounts = useMemo(() => {
    const counts: Record<SessionFilter, number> = { all: sessions.length, attention: 0, running: 0, review: 0 };
    for (const session of sessions)
      for (const value of ["attention", "running", "review"] as const)
        if (matchesSessionFilter(stateOf(session), value)) counts[value]++;
    return counts;
  }, [sessions, stateOf]);
  const groups = useMemo(
    () => sortGroups(groupSessionsByProject(sessions), sortMode, stateOf),
    [sessions, sortMode, stateOf]
  );
  const projectColors = useMemo(
    () => assignProjectColors(groups.map((group) => group.name)),
    [groups]
  );
  const reposById = useMemo(() => new Map((repos ?? []).map((repo) => [repo.id, repo])), [repos]);
  const workingCount = workingIds.size;
  const sortedSessions = useMemo(() => sortByAttention([...sessions].sort((a, b) =>
    sortMode === "alpha" ? byDisplayTitle(a, b) : Date.parse(b.updated_at) - Date.parse(a.updated_at)
  ), stateOf).filter((session) => matchesSessionFilter(stateOf(session), filter)), [sessions, sortMode, stateOf, filter]);
  const filteredEmpty = filter !== "all" && filterCounts[filter] === 0;

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(COLLAPSED_KEY, String(next));
      return next;
    });
  };

  const isCollapsed = collapsed && presentation === "sidebar";
  const transition = useWorkspaceTransition(resizing);
  const collapsedRail = (
      <div className="flex min-h-0 w-10 flex-1 flex-col">
        <button
          type="button"
          aria-label="Expand sessions"
          title="Expand sessions"
          onClick={toggleCollapsed}
          className="grid size-10 place-items-center text-ink-400 hover:bg-ink-800 hover:text-ink-100"
        >
          <SidebarExpand className="size-4" />
        </button>
        <button
          type="button"
          aria-label="New session"
          title="New session"
          onClick={() => onNew()}
          className="grid size-10 place-items-center text-ink-400 hover:bg-ink-800 hover:text-ink-100"
        >
          <Plus className="size-4" strokeWidth={2} />
        </button>
        <div className="mt-2 flex flex-1 justify-center text-ink-400">
          {workingCount > 0 ? (
            <span
              aria-label={`${workingCount} ${workingCount === 1 ? "session" : "sessions"} working`}
              title={`${workingCount} working`}
              className="mt-1 size-1.5 shrink-0 animate-pulse rounded-full bg-sky-400"
            />
          ) : null}
          <span className="text-[10px] font-semibold tracking-wide uppercase [writing-mode:vertical-rl]">
            Sessions · {sessions.length}
            {workingCount > 0 ? ` · ${workingCount} working` : ""}
          </span>
        </div>
      </div>
  );

  return (
    <motion.aside layout={!resizing} layoutDependency={isCollapsed} transition={transition}
      ref={panelRef}
      aria-label="Sessions"
      data-resizing={resizing ? "true" : "false"}
      style={presentation === "sidebar" ? { width: isCollapsed ? 40 : width } : undefined}
      className={presentation === "drawer" ? "relative flex min-h-0 w-full flex-1 flex-col bg-ink-900 [&_button]:min-h-10 [&_button]:min-w-10" : "session-sidebar relative hidden shrink-0 flex-col border-r border-ink-800 bg-ink-900 md:flex"}
    >
      {isCollapsed ? collapsedRail : null}
      <motion.div layout="position" className="min-h-0 flex-1 flex-col" style={{ display: isCollapsed ? "none" : "flex" }}>
      {presentation === "sidebar" ? <div
        {...resizerProps}
        onDoubleClick={toggleCollapsed}
        aria-label="Resize sessions panel"
        title="Drag to resize · double-click to collapse"
        className="app-panel-resizer absolute inset-y-0 -right-1 z-30 w-2 cursor-col-resize touch-none outline-none"
      /> : null}
      <div className="px-3 pt-3 pb-3">
        <button
          type="button"
          onClick={() => { onSearch?.(); openCommandPalette(); }}
          className="flex w-full items-center gap-2 rounded-lg border border-ink-700/60 bg-ink-800 px-3 py-2 text-sm text-ink-400 transition-colors hover:border-ink-600"
        >
          <Search className="size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0 flex-1 text-left">Search</span>
          <kbd className="font-sans text-xs text-ink-400">⌘K</kbd>
        </button>
      </div>
      {archive.viewing ? <SessionArchiveList archive={archive} /> : <>
      <div className="flex items-center justify-between px-4 pb-1.5">
        <span className="text-[11px] font-semibold tracking-widest text-ink-400 uppercase">
          {grouping === "project" ? "Projects" : "Sessions"}
        </span>
        <div className="flex items-center gap-1 text-ink-400">
          <SessionListOptions grouping={grouping} sort={sortMode}
            onGroupingChange={value => { setGrouping(value); window.localStorage.setItem(GROUPING_KEY, value); }}
            onSortChange={value => { setSortMode(value); window.localStorage.setItem(SORT_KEY, value); }}
          />
          <button
            type="button"
            aria-label="New session"
            title="New session"
            onClick={() => onNew()}
            className="grid size-6 place-items-center rounded-md hover:bg-ink-800 hover:text-ink-200"
          >
            <Plus className="size-3.5" strokeWidth={2} />
          </button>
          {presentation === "sidebar" ? <button
            type="button"
            aria-label="Collapse sessions"
            title="Collapse sessions"
            onClick={toggleCollapsed}
            className="grid size-6 place-items-center rounded-md hover:bg-ink-800 hover:text-ink-200"
          >
            <SidebarCollapse className="size-3.5" />
          </button> : null}
        </div>
      </div>
      {listState === "ready" ? <SessionListFilters value={filter} counts={filterCounts} onChange={setFilter} /> : null}
      {archive.busy ? <p role="status" className="px-4 pb-2 text-xs text-ink-400">Updating sessions…</p> : null}
      <motion.nav layoutScroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2 pb-3 text-[13px]">
        {listState === "ready" && loadState?.error ? <div role="alert" className="px-4 py-3 text-xs text-accent-amber">{loadState.error}<button type="button" onClick={loadState.onRetry} className="mt-2 block underline underline-offset-2">Retry</button></div> : null}
        {listState === "loading" ? <div role="status" aria-label="Loading sessions" className="space-y-3 p-3"><span className="sr-only">Loading sessions</span>{[1, 2, 3].map(row => <div key={row} className="bg-ink-800 h-8 animate-pulse rounded-md" />)}</div> : listState === "error" ? <div role="alert" className="px-4 py-3 text-xs text-accent-amber">{loadState?.error}<button type="button" onClick={loadState?.onRetry} className="mt-2 block underline underline-offset-2">Retry</button></div> : listState === "empty" ? (
          <p className="px-2 py-6 text-center text-[11px] text-ink-400">
            No sessions yet. Start one from the composer.
          </p>
        ) : filteredEmpty ? (
          <p role="status" className="px-2 py-6 text-center text-[11px] text-ink-400">
            No sessions match this filter.
          </p>
        ) : grouping === "list" ? <SessionItems sessions={sortedSessions} selectedId={selectedId} renderSession={session => (
          <SessionRow key={session.id} session={session} state={stateOf(session)} selected={session.id === selectedId}
            onSelect={onSelect} onDelete={onDelete} showProject />
        )} /> : (
          groups.map((group) => (
            <ProjectGroupSection
              key={group.project ?? "__general__"}
              group={group}
              colorClass={projectColors.get(group.name) ?? "bg-project-neutral"}
              repo={reposById.get(group.sessions.find((session) => session.repo_id)?.repo_id ?? "")}
              selectedId={selectedId}
              workingIds={workingIds}
              stateOf={stateOf}
              filter={filter}
              onSelect={onSelect}
              onNew={onNew}
              onDelete={onDelete}
              archive={archive}
              onOpenSettings={(repoId, tab) => openProjectSettings({ repoId, tab })}
            />
          ))
        )}
      </motion.nav>
      <button type="button" disabled={archive.busy} onClick={() => void archive.show()} className="mx-3 mb-3 flex items-center gap-2 rounded-md px-2 py-2 text-[13px] text-ink-400 hover:bg-ink-800 hover:text-ink-100 disabled:opacity-50">
        <Archive className="size-4" aria-hidden="true" />
        Archived sessions
      </button>
      </>}
      </motion.div>
    </motion.aside>
  );
}
