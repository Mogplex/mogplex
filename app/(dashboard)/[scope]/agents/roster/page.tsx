"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Plus, Settings } from "iconoir-react";
import { useAgents } from "@/hooks/use-agents";
import { useAgentUsage } from "@/hooks/use-agent-usage";
import { useActiveTeamId } from "@/components/active-scope-provider";
import type { Agent } from "@/lib/types";
import { useAgentCategories } from "@/hooks/use-agent-categories";
import { useModels } from "@/hooks/use-models";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { SearchField, SectionLabel, SelectField, Toolbar } from "@/components/kit/controls";
import { isRosterSort, ROSTER_SORT_OPTIONS, sortRosterAgents, type RosterSort } from "@/lib/agents/roster-sort";
import { EmptyState } from "@/components/kit/empty-state";
import { Page } from "@/components/kit/page-head";
import { AgentsPageHead } from "@/components/agents/agents-page-head";
import { AgentCard } from "./_components/agent-card";
import { AgentEditDialog } from "./_components/agent-edit-dialog";
import { AgentRunDialog } from "./_components/agent-run-dialog";
import {
  NewCategoryDialog,
  ManageCategoriesDialog,
  DeleteCategoryDialog,
} from "./_components/category-dialogs";
import {
  useCategoryData,
  useAgentsByCategory,
  builtInCategoryEntries,
} from "./_components/roster-hooks";
import { useAgentEditor } from "./_components/use-agent-editor";
import { useCategoryEditor } from "./_components/use-category-editor";
import { SkeletonList } from "@/components/skeleton-list";

const GRID_CLASS = "grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3";

/** A category chip: the label, then its count in the quieter count colour. */
function CategoryTab({ value, label, count }: { value: string; label: string; count: number }) {
  return (
    <TabsTrigger
      value={value}
      className="app-chip h-6 rounded-full px-2 text-xs font-[450] shadow-none data-[state=active]:bg-[var(--wash)] data-[state=active]:text-[var(--text-1)] data-[state=active]:shadow-none"
    >
      {label} <span className="app-count">{count}</span>
    </TabsTrigger>
  );
}

export default function AgentRosterPage() {
  const { agents, isLoading, error, mutate } = useAgents();
  const { usage, mutate: mutateUsage } = useAgentUsage();
  const activeTeamId = useActiveTeamId();
  const [runningAgent, setRunningAgent] = useState<Agent | null>(null);
  const { categories, mutate: mutateCategories } = useAgentCategories();
  const {
    models: enabledModels,
    catalog: modelCatalog,
    defaultModelId,
  } = useModels("agents");
  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState<RosterSort>("last-run");
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const {
    allCategoryEntries,
    renderedCategorySlugsRef,
    customCategories,
    renderedCategorySlugs,
  } = useCategoryData(categories);

  const { agentsByCategory, uncategorizedCustomAgents } = useAgentsByCategory(
    agents,
    allCategoryEntries,
    renderedCategorySlugs,
    deferredSearchQuery
  );

  // Which chips exist: categories that have agents at all, so a search
  // never hides a chip.
  const populated = useMemo(() => {
    const slugs = new Set<string>();
    let uncategorized = false;
    for (const agent of agents) {
      if (typeof agent.category === "string" && renderedCategorySlugs.has(agent.category)) {
        slugs.add(agent.category);
      } else if (!agent.is_preset) {
        uncategorized = true;
      }
    }
    return { slugs, uncategorized };
  }, [agents, renderedCategorySlugs]);
  const populatedCategories = allCategoryEntries.filter(([slug]) => populated.slugs.has(slug));
  // A chip whose last agent goes (deleted, moved, its category removed)
  // unmounts; fall back to All rather than leave no tab selected.
  const [tab, setTab] = useState("all");
  const activeTab =
    tab === "all" ||
    (tab === "uncategorized" ? populated.uncategorized : populated.slugs.has(tab))
      ? tab
      : "all";
  // Forget the vanished chip, so it does not re-select itself if its
  // category fills again (a new agent, or a teammate's change on refetch).
  if (tab !== activeTab) setTab(activeTab);
  const ordered = (list: Agent[]) => sortRosterAgents(list, sort, usage);

  const editor = useAgentEditor({
    agents,
    enabledModels,
    defaultModelId,
    renderedCategorySlugsRef,
    mutate,
    activeTeamId,
  });

  // The phone chrome's action; memoized per the shell chrome contract.
  const { createBlank } = editor;
  const newAgentAction = useMemo(
    () => (
      <Button type="button" size="sm" onClick={createBlank}>
        <Plus aria-hidden="true" />
        New agent
      </Button>
    ),
    [createBlank]
  );

  const categoryEditor = useCategoryEditor({
    mutate,
    mutateCategories,
    setEditCategory: editor.setEditCategory,
  });

  const totalShown =
    Array.from(agentsByCategory.values()).reduce((sum, list) => sum + list.length, 0) +
    uncategorizedCustomAgents.length;
  const searchEmpty = deferredSearchQuery.trim() !== "" && totalShown === 0;

  const card = (agent: Agent) => (
    <AgentCard
      key={agent.id}
      agent={agent}
      onCustomize={agent.is_preset ? () => editor.forkAndEdit(agent) : undefined}
      onEdit={!agent.is_preset ? () => editor.openEdit(agent) : undefined}
      onDelete={!agent.is_preset ? () => editor.deleteAgent(agent.id) : undefined}
      onRun={() => setRunningAgent(agent)}
      usage={usage[agent.id]}
      saving={editor.saving}
    />
  );

  return (
    <Page data-testid="agent-roster">
      <AgentsPageHead
        phoneAction={newAgentAction}
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              className="hidden lg:inline-flex"
              onClick={() => categoryEditor.setManageCategoriesOpen(true)}
            >
              Manage categories
            </Button>
            <Button type="button" onClick={editor.createBlank}>
              <Plus aria-hidden="true" />
              New agent
            </Button>
          </>
        }
      />

      <Toolbar>
        <SearchField
          label="Search agents"
          placeholder="Search agents by name or description"
          value={searchQuery}
          onChange={setSearchQuery}
          className="w-full max-w-[420px]"
        />
        <SelectField
          label="Sort agents"
          value={sort}
          onChange={(event) => {
            const next = event.target.value;
            if (isRosterSort(next)) setSort(next);
          }}
          className="hidden lg:inline-flex"
        >
          {ROSTER_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Manage categories"
          className="lg:hidden"
          onClick={() => categoryEditor.setManageCategoriesOpen(true)}
        >
          <Settings aria-hidden="true" />
        </Button>
      </Toolbar>

      {error && (
        <p role="alert" className="mb-3 text-sm text-[var(--bad)]">
          Failed to load agents
        </p>
      )}
      {editor.saveError && !editor.isDialogOpen && (
        <p role="alert" className="mb-3 text-sm text-[var(--bad)]">
          {editor.saveError}
        </p>
      )}

      {isLoading && (
        <SkeletonList
          label="Loading agents"
          rows={6}
          className={`${GRID_CLASS} space-y-0`}
          rowClassName="h-28 rounded-[10px]"
        />
      )}

      {!isLoading && (
        <Tabs value={activeTab} onValueChange={setTab} className="gap-0">
          <TabsList aria-label="Agent categories" className="app-chips h-auto w-auto justify-start">
            <CategoryTab value="all" label="All" count={totalShown} />
            {populatedCategories.map(([slug, { label }]) => (
              <CategoryTab
                key={slug}
                value={slug}
                label={label}
                count={agentsByCategory.get(slug)?.length ?? 0}
              />
            ))}
            {populated.uncategorized && (
              <CategoryTab
                value="uncategorized"
                label="Needs category"
                count={uncategorizedCustomAgents.length}
              />
            )}
          </TabsList>

          <TabsContent value="all" className="flex flex-col gap-2">
            {allCategoryEntries.map(([slug, { label }]) => {
              const catAgents = agentsByCategory.get(slug) ?? [];
              if (catAgents.length === 0) return null;
              return (
                <section key={slug}>
                  <SectionLabel meta={`${catAgents.length} agent${catAgents.length === 1 ? "" : "s"}`}>
                    <h2 className="m-0 text-xs font-normal">{label}</h2>
                  </SectionLabel>
                  <div className={GRID_CLASS}>{ordered(catAgents).map(card)}</div>
                </section>
              );
            })}
            {uncategorizedCustomAgents.length > 0 && (
              <section>
                <SectionLabel
                  meta={`${uncategorizedCustomAgents.length} agent${uncategorizedCustomAgents.length === 1 ? "" : "s"}`}
                >
                  <h2 className="m-0 text-xs font-normal">Needs category</h2>
                </SectionLabel>
                <div className={GRID_CLASS}>{ordered(uncategorizedCustomAgents).map(card)}</div>
              </section>
            )}
            {searchEmpty && (
              <EmptyState
                title={`No agents match “${deferredSearchQuery}”.`}
                text="Try another name or part of a description."
              />
            )}
          </TabsContent>

          {populatedCategories.map(([slug]) => {
            const catAgents = agentsByCategory.get(slug) ?? [];
            return (
              <TabsContent key={slug} value={slug} className="pt-2">
                <div className={GRID_CLASS}>{ordered(catAgents).map(card)}</div>
                {catAgents.length === 0 && (
                  <EmptyState title={`No agents in this category match “${deferredSearchQuery}”.`} />
                )}
              </TabsContent>
            );
          })}
          <TabsContent value="uncategorized" className="pt-2">
            <div className={GRID_CLASS}>{ordered(uncategorizedCustomAgents).map(card)}</div>
            {uncategorizedCustomAgents.length === 0 && (
              <EmptyState title={`No agents that need a category match “${deferredSearchQuery}”.`} />
            )}
          </TabsContent>
        </Tabs>
      )}

      <AgentEditDialog
        isOpen={editor.isDialogOpen}
        isCreating={editor.isCreating}
        editName={editor.editName}
        setEditName={editor.setEditName}
        editDescription={editor.editDescription}
        setEditDescription={editor.setEditDescription}
        editPrompt={editor.editPrompt}
        setEditPrompt={editor.setEditPrompt}
        editCategory={editor.editCategory}
        setEditCategory={editor.setEditCategory}
        saving={editor.saving}
        saveError={editor.saveError}
        setSaveError={editor.setSaveError}
        enabledModels={enabledModels}
        modelCatalog={modelCatalog}
        defaultModelId={defaultModelId}
        builtInCategoryEntries={builtInCategoryEntries}
        customCategories={customCategories}
        onClose={editor.closeEditor}
        onSave={editor.saveEdit}
        onOpenNewCategory={categoryEditor.openNewCategoryDialog}
        skillIds={editor.editSkillIds}
        setSkillIds={editor.setEditSkillIds}
        ruleIds={editor.editRuleIds}
        setRuleIds={editor.setEditRuleIds}
        shared={editor.editShared}
        setShared={editor.setEditShared}
        canShare={editor.canShare}
        canEditSharing={editor.canEditSharing}
      />

      <AgentRunDialog
        agent={runningAgent}
        onClose={() => setRunningAgent(null)}
        onStarted={() => void mutateUsage()}
      />

      <NewCategoryDialog
        open={categoryEditor.newCategoryOpen}
        label={categoryEditor.newCategoryLabel}
        setLabel={categoryEditor.setNewCategoryLabel}
        saving={categoryEditor.newCategorySaving}
        error={categoryEditor.newCategoryError}
        onClose={categoryEditor.closeNewCategoryDialog}
        onCreate={categoryEditor.createCategory}
      />

      <ManageCategoriesDialog
        open={categoryEditor.manageCategoriesOpen}
        setOpen={categoryEditor.setManageCategoriesOpen}
        customCategories={customCategories}
        onDelete={categoryEditor.setCategoryToDelete}
        onNewCategory={categoryEditor.openNewCategoryDialog}
      />

      <DeleteCategoryDialog
        category={categoryEditor.categoryToDelete}
        deleting={!!categoryEditor.deletingCategoryId}
        onCancel={() => categoryEditor.setCategoryToDelete(null)}
        onConfirm={categoryEditor.confirmDeleteCategory}
      />
    </Page>
  );
}
