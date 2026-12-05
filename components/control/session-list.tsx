"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { motion } from "motion/react";
import {
  Archive,
  EditPencil,
  NavArrowRight,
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
import { cn } from "@/lib/utils";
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
const SORT_KEY = "mogplex.sessionList.sort";
const GROUPING_KEY = "mogplex.sessionList.grouping";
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
    <motion.div layout="position" className="control-group">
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
          className="control-project-row"
        >
          <NavArrowRight aria-hidden="true" strokeWidth={2} />
          <RepoProjectMark repo={repo} fallbackClass={colorClass} />
          <span className="min-w-0 truncate">{group.name}</span>
          <span className="app-count">{matching.length}</span>
        </button>
      </ProjectRowActions>
      {open ? (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="control-group-list">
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
              className="control-show-more"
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
 * Session rail: 280px beside the sidebar (240 beside the icon rail), sessions
 * grouped under collapsible project sections with palette search, filters and
 * sort, collapsing to a 40px strip. The collapse persists to localStorage;
 * below 1024 the same list renders inside the sessions sheet.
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
  const transition = useWorkspaceTransition(false);
  const collapsedRail = (
    <div className="control-rail-collapsed">
      <button
        type="button"
        aria-label="Expand sessions"
        title="Expand sessions"
        onClick={toggleCollapsed}
        className="control-icon-btn"
      >
        <SidebarExpand className="size-4" />
      </button>
      <button
        type="button"
        aria-label="New session"
        title="New session"
        onClick={() => onNew()}
        className="control-icon-btn"
      >
        <EditPencil className="size-4" strokeWidth={1.8} />
      </button>
      {workingCount > 0 ? (
        <span
          aria-label={`${workingCount} ${workingCount === 1 ? "session" : "sessions"} working`}
          title={`${workingCount} working`}
          className="mt-3 size-1.5 shrink-0 animate-pulse rounded-full bg-[var(--info)]"
        />
      ) : null}
      <span className="control-rail-collapsed-label">
        Sessions · {sessions.length}
        {workingCount > 0 ? ` · ${workingCount} working` : ""}
      </span>
    </div>
  );

  return (
    <motion.aside layout layoutDependency={isCollapsed} transition={transition}
      aria-label="Sessions"
      data-collapsed={isCollapsed ? "true" : "false"}
      className={cn("control-rail", presentation === "drawer" && "control-rail--sheet")}
    >
      {isCollapsed ? collapsedRail : null}
      <motion.div layout="position" className="min-h-0 flex-1 flex-col" style={{ display: isCollapsed ? "none" : "flex" }}>
      <div className="control-rail-head">
        <button
          type="button"
          onClick={() => { onSearch?.(); openCommandPalette(); }}
          className="control-rail-search"
        >
          <Search className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Search</span>
          <kbd>⌘K</kbd>
        </button>
        <button
          type="button"
          aria-label="New session"
          title="New session"
          onClick={() => onNew()}
          className="control-icon-btn"
        >
          <EditPencil className="size-4" strokeWidth={1.8} />
        </button>
        {presentation === "sidebar" ? <button
          type="button"
          aria-label="Collapse sessions"
          title="Collapse sessions"
          onClick={toggleCollapsed}
          className="control-icon-btn"
        >
          <SidebarCollapse className="size-4" />
        </button> : null}
      </div>
      {archive.viewing ? <SessionArchiveList archive={archive} /> : <>
      {listState === "ready" ? <SessionListFilters value={filter} counts={filterCounts} onChange={setFilter} /> : null}
      <div className="app-section-label control-rail-label">
        <span>{grouping === "project" ? "Projects" : "Sessions"}</span>
        <span className="app-meta">{sortMode === "alpha" ? "A–Z" : "Recent"}</span>
        <SessionListOptions grouping={grouping} sort={sortMode}
          onGroupingChange={value => { setGrouping(value); window.localStorage.setItem(GROUPING_KEY, value); }}
          onSortChange={value => { setSortMode(value); window.localStorage.setItem(SORT_KEY, value); }}
        />
      </div>
      {archive.busy ? <p role="status" className="app-meta px-2 pb-2">Updating sessions…</p> : null}
      <motion.nav layoutScroll className="control-groups">
        {listState === "ready" && loadState?.error ? <div role="alert" className="control-rail-note">{loadState.error}<button type="button" onClick={loadState.onRetry} className="mt-2 block w-full font-medium text-[var(--text-1)] underline underline-offset-2">Retry</button></div> : null}
        {listState === "loading" ? <div role="status" aria-label="Loading sessions" className="space-y-2 p-2"><span className="sr-only">Loading sessions</span>{[1, 2, 3].map(row => <div key={row} className="control-skeleton h-9" />)}</div> : listState === "error" ? <div role="alert" className="control-rail-note">{loadState?.error}<button type="button" onClick={loadState?.onRetry} className="mt-2 block w-full font-medium text-[var(--text-1)] underline underline-offset-2">Retry</button></div> : listState === "empty" ? (
          <p className="control-rail-note">
            No sessions yet. Start one from the composer.
          </p>
        ) : filteredEmpty ? (
          <p role="status" className="control-rail-note">
            No sessions match this filter.
          </p>
        ) : grouping === "list" ? <div className="control-group-list"><SessionItems sessions={sortedSessions} selectedId={selectedId} renderSession={session => (
          <SessionRow key={session.id} session={session} state={stateOf(session)} selected={session.id === selectedId}
            onSelect={onSelect} onDelete={onDelete} showProject />
        )} /></div> : (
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
      <div className="control-rail-foot">
        <button type="button" disabled={archive.busy} onClick={() => void archive.show()} className="app-list-row">
          <Archive aria-hidden="true" strokeWidth={1.8} />
          Archived sessions
        </button>
      </div>
      </>}
      </motion.div>
    </motion.aside>
  );
}
