"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { RepoSettingsForm } from "@/components/repo-settings-form";
import { RepoSecretsPanel } from "@/components/repo-secrets-panel";
import { RepoSnapshotPanel } from "@/components/repo-snapshot-panel";
import { RepoSkillsPanel } from "@/components/repo-skills-panel";
import { RepoRulesPanel } from "@/components/repo-rules-panel";
import { RepoModelsPanel } from "@/components/repo-models-panel";
import { useRepos } from "@/hooks/use-repos";
import { useRepoSettingsActions } from "@/hooks/use-repo-settings-actions";
import { EnvVarsPanel } from "./env-vars-panel";
import { SettingsTabStrip } from "./settings-tab-strip";

import type { ProjectSettingsTab } from "@/hooks/use-project-settings-drawer";
export type { ProjectSettingsTab } from "@/hooks/use-project-settings-drawer";

const TABS: { id: ProjectSettingsTab; label: string }[] = [
  { id: "env", label: "Environment variables" },
  { id: "general", label: "General" },
  { id: "secrets", label: "GitHub Secrets" },
  { id: "skills", label: "Skills" },
  { id: "rules", label: "Rules" },
  { id: "models", label: "Models" },
  { id: "snapshot", label: "Snapshot" },
];

/**
 * Right-side drawer over Command Center for one project's settings. It reads
 * the repo from the shared repos cache, so saves show up everywhere at once.
 */
export function ProjectSettingsDrawer({
  repoId,
  tab,
  onTabChange,
  onClose,
  requestedEnvNames,
  requestedFor,
}: {
  repoId: string | null;
  tab: ProjectSettingsTab;
  /** Variable names Control asked the operator to fill in. */
  requestedEnvNames?: readonly string[];
  /** The session that asked for them. */
  requestedFor?: string;
  onTabChange: (tab: ProjectSettingsTab) => void;
  onClose: () => void;
}) {
  const { repos, isLoading, error, mutate } = useRepos({
    showHidden: true,
    enabled: repoId !== null,
  });
  const { saveRepo, restartRepoSandbox } = useRepoSettingsActions(mutate);
  const repo = repos.find((item) => item.id === repoId) ?? null;

  return (
    <Sheet open={repoId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" resizable sizeId="project-settings" defaultSize={560} className="gap-0">
        <SheetHeader className="border-border border-b">
          <SheetTitle>Project settings</SheetTitle>
          <SheetDescription>
            {repo?.full_name ?? "Settings for this project"}
          </SheetDescription>
        </SheetHeader>
        {repo ? (
          <Tabs
            value={tab}
            onValueChange={(value) => onTabChange(value as ProjectSettingsTab)}
            className="min-h-0 flex-1 gap-0"
          >
            <SettingsTabStrip tabs={TABS} value={tab} />
            <div className="min-h-0 flex-1 overflow-y-auto">
              {/* Keyed by repo so each project opens with its own saved draft;
                  force-mounted so unsaved edits survive a tab switch. */}
              <TabsContent
                value="env"
                forceMount
                className="data-[state=inactive]:hidden"
              >
                <EnvVarsPanel
                  key={repo.id}
                  repo={repo}
                  onSave={saveRepo}
                  requestedNames={requestedEnvNames}
                  requestedFor={requestedFor}
                  onCancel={onClose}
                />
              </TabsContent>
              <TabsContent
                value="general"
                forceMount
                className="data-[state=inactive]:hidden"
              >
                <RepoSettingsForm
                  key={repo.id}
                  repo={repo}
                  onSave={saveRepo}
                  onRestart={restartRepoSandbox}
                />
              </TabsContent>
              <TabsContent value="secrets">
                <RepoSecretsPanel repo={repo} />
              </TabsContent>
              <TabsContent value="skills">
                <RepoSkillsPanel repo={repo} />
              </TabsContent>
              <TabsContent value="rules">
                <RepoRulesPanel repo={repo} />
              </TabsContent>
              <TabsContent value="models">
                <RepoModelsPanel repo={repo} />
              </TabsContent>
              <TabsContent value="snapshot">
                <RepoSnapshotPanel repo={repo} />
              </TabsContent>
            </div>
          </Tabs>
        ) : (
          <p className="text-muted-foreground p-4 text-sm">
            {isLoading
              ? "Loading project…"
              : error
                ? "Could not load this project. Close and try again."
                : "This project is no longer connected."}
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
