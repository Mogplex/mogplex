"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Filter } from "iconoir-react";
import { useActiveTeamId } from "@/components/active-scope-provider";
import { useIsCompactShell } from "@/hooks/use-mobile";
import { useRepos } from "@/hooks/use-repos";
import { AgentsPageHead } from "@/components/agents/agents-page-head";
import { Toolbar } from "@/components/kit/controls";
import { Page } from "@/components/kit/page-head";
import { Panel, PanelHead } from "@/components/kit/panel";
import type {
  ContextSectionProps,
  MemoryLane,
  MemoryPayload,
  MemoryResourceScope,
} from "./context-section-types";
import { LANE_INFO } from "./context-section-types";
import {
  buildMemoryUrl,
  emptyMemoryPayload,
  fetchMemoryGroups,
  isCurrentProject,
  scopeForWrites,
} from "./context-section-utils";
import { ActionButtons, LaneTabs } from "./memory-actions";
import { MemoryComposer } from "./memory-composer";
import { MemoryList } from "./memory-list";
import {
  ProjectSelect,
  ScopeControls,
  SearchControls,
} from "./memory-filters";
import { useMemoryMutations } from "./use-memory-mutations";

export function ContextSection({
  compact,
  repoId,
  repoName,
  workspaceSessionId,
}: ContextSectionProps) {
  const activeTeamId = useActiveTeamId();
  const compactShell = useIsCompactShell();
  const [lane, setLane] = useState<MemoryLane>("semantic");
  const [resourceScope, setResourceScope] =
    useState<MemoryResourceScope>("all");
  const [projectFilter, setProjectFilter] = useState(repoId ?? "all");
  const [projectTouched, setProjectTouched] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [query, setQuery] = useState("");
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");

  useEffect(() => {
    if (!projectTouched) setProjectFilter(repoId ?? "all");
  }, [projectTouched, repoId]);

  useEffect(() => {
    if (!activeTeamId && resourceScope === "team") {
      setResourceScope("all");
    }
  }, [activeTeamId, resourceScope]);

  const selectedRepoId = projectFilter === "all" ? null : projectFilter;
  const memoriesUrl = buildMemoryUrl({
    repoId: selectedRepoId,
    resourceScope,
    q: query,
  });
  const memoriesKey =
    resourceScope === "team" && !activeTeamId
      ? null
      : ([memoriesUrl, resourceScope, activeTeamId] as [
          string,
          MemoryResourceScope,
          string | null,
        ]);
  const {
    data: payload = emptyMemoryPayload(),
    error: memoriesError,
    isLoading: loading,
    mutate,
  } = useSWR<MemoryPayload, Error>(memoriesKey, fetchMemoryGroups);
  const memories = payload.groups;
  const counts = payload.counts;

  const projectListScope: Exclude<MemoryResourceScope, "all"> =
    resourceScope === "team" ? "team" : "personal";
  const { repos } = useRepos({ teamId: projectListScope === "team" ? activeTeamId : null, enabled: projectListScope !== "team" || Boolean(activeTeamId) });

  const repoLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const repo of repos) labels.set(repo.id, repo.full_name);
    if (repoId && !labels.has(repoId)) {
      labels.set(repoId, repoName || "Current project");
    }
    return labels;
  }, [repoId, repoName, repos]);
  const projectOptions = useMemo(
    () => Array.from(repoLabels, ([id, label]) => ({ id, label })),
    [repoLabels]
  );

  useEffect(() => {
    if (
      projectFilter !== "all" &&
      projectTouched &&
      !repoLabels.has(projectFilter)
    ) {
      setProjectFilter("all");
    }
  }, [projectFilter, projectTouched, repoLabels]);

  const currentMemories = memories[lane] || [];
  const totalCount = Object.values(counts).reduce((acc, n) => acc + n, 0);
  const writeScope = scopeForWrites(resourceScope);
  const writeWorkspaceSessionId =
    isCurrentProject(projectFilter, repoId) && workspaceSessionId
      ? workspaceSessionId
      : null;

  const mutations = useMemoryMutations({
    lane,
    writeScope,
    activeTeamId,
    selectedRepoId,
    workspaceSessionId: writeWorkspaceSessionId,
    refresh: mutate,
  });
  const { busyId } = mutations;
  const errorMessage = mutations.error || memoriesError?.message || null;

  const addMemory = async () => {
    const content = newContent.trim();
    if (!content) return;
    if (await mutations.addMemory(content)) setNewContent("");
  };
  const saveMemory = async (id: string) => {
    const content = editingContent.trim();
    if (!content) return;
    if (await mutations.saveMemory(id, content)) {
      setEditingId(null);
      setEditingContent("");
    }
  };
  const deleteMemory = async (id: string) => {
    if (await mutations.deleteMemory(id)) {
      if (editingId === id) {
        setEditingId(null);
        setEditingContent("");
      }
    }
  };

  const submitSearch = () => setQuery(searchDraft.trim());
  // Emptying the field shows the whole lane again without another Enter.
  const changeSearchDraft = (value: string) => {
    setSearchDraft(value);
    if (!value.trim()) setQuery("");
  };
  const selectProject = (value: string) => {
    setProjectTouched(true);
    setProjectFilter(value);
  };
  const handleStartEdit = (memory: { id: string; content: string }) => {
    setEditingId(memory.id);
    setEditingContent(memory.content);
  };
  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingContent("");
  };

  const list = (
    <MemoryList
      memories={currentMemories}
      lane={lane}
      repoLabels={repoLabels}
      compact={compact}
      loading={loading}
      memoriesError={memoriesError}
      editingId={editingId}
      busyId={busyId}
      editingContent={editingContent}
      onEditingContentChange={setEditingContent}
      onStartEdit={handleStartEdit}
      onSaveMemory={(id) => void saveMemory(id)}
      onCancelEdit={handleCancelEdit}
      onDeleteMemory={(id) => void deleteMemory(id)}
    />
  );
  const composer = (
    <MemoryComposer
      lane={lane}
      writeScope={writeScope}
      query={query}
      newContent={newContent}
      onNewContentChange={setNewContent}
      creating={busyId === "create"}
      onAdd={() => void addMemory()}
      compact={compact}
    />
  );
  const actions = (
    <ActionButtons
      busyId={busyId}
      onPrune={() => void mutations.pruneMemories()}
      onCheckpoint={() => void mutations.checkpoint()}
      compact={compact}
    />
  );

  if (compact) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="border-border space-y-2 border-b p-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="ui-label">Memories</div>
              <div className="text-muted-foreground text-[11px]">
                {totalCount} stored
              </div>
            </div>
            {actions}
          </div>
          <div className="flex items-center gap-1">
            <Filter className="text-muted-foreground size-3.5 shrink-0" />
            <ScopeControls
              resourceScope={resourceScope}
              onScopeChange={setResourceScope}
              activeTeamId={activeTeamId}
            />
          </div>
          <div className="flex gap-1">
            <ProjectSelect
              projectFilter={projectFilter}
              onProjectChange={selectProject}
              projectOptions={projectOptions}
            />
          </div>
          <SearchControls
            searchDraft={searchDraft}
            onSearchDraftChange={changeSearchDraft}
            onSubmitSearch={submitSearch}
          />
          {errorMessage && (
            <div className="text-destructive text-[11px]">{errorMessage}</div>
          )}
        </div>
        <LaneTabs lane={lane} onLaneChange={setLane} counts={counts} compact />
        {list}
        {composer}
      </div>
    );
  }

  return (
    <Page data-testid="agent-memories">
      <AgentsPageHead actions={compactShell ? undefined : actions} />
      <p className="app-meta mt-3 mb-1">
        What Control recalls at the start of every turn: facts, procedures, and
        recent events for you and the selected project.
      </p>

      <Toolbar>
        <ScopeControls
          resourceScope={resourceScope}
          onScopeChange={setResourceScope}
          activeTeamId={activeTeamId}
        />
        <ProjectSelect
          projectFilter={projectFilter}
          onProjectChange={selectProject}
          projectOptions={projectOptions}
        />
        <SearchControls
          searchDraft={searchDraft}
          onSearchDraftChange={changeSearchDraft}
          onSubmitSearch={submitSearch}
        />
      </Toolbar>
      {errorMessage && (
        <p role="alert" className="mb-3 text-sm text-[var(--bad)]">
          {errorMessage}
        </p>
      )}

      <LaneTabs lane={lane} onLaneChange={setLane} counts={counts} />

      <Panel flush className="mt-3 flex min-h-[360px] flex-col" data-testid="memories-lane">
        <PanelHead>
          {LANE_INFO[lane].label}
          <span className="app-meta ml-auto hidden min-w-0 truncate lg:inline">
            {LANE_INFO[lane].desc}
          </span>
        </PanelHead>
        {list}
        {composer}
      </Panel>

      {/* The board's phone head has no room for these; they follow the lane. */}
      {compactShell ? (
        <div className="mt-4 flex items-center gap-2" data-testid="memories-maintenance">
          {actions}
        </div>
      ) : null}
    </Page>
  );
}
