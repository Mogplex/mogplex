"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Chip, SearchField, SelectField, Toolbar } from "@/components/kit/controls";
import { EmptyState } from "@/components/kit/empty-state";
import { PageHead } from "@/components/kit/page-head";
import { SettingsCard, SettingsNote, SettingsSection } from "@/components/kit/settings";
import { StatusDot } from "@/components/kit/status-dot";
import { Button } from "@/components/ui/button";
import {
  ProjectSettingsDrawer,
  type ProjectSettingsTab,
} from "@/components/project-settings/project-settings-drawer";
import { SandboxLaunchProvider } from "@/components/sandbox-launch-provider";
import { scopedHref } from "@/lib/scoped-href";
import { trackActivation } from "@/lib/activation-tracking";
import { useUser } from "@/hooks/use-user";
import {
  activeOwnerRepos,
  filterRepositories,
  groupRepositoriesByOwner,
  notConnectedReasons,
  repoOwner,
  splitByAppConnection,
} from "@/lib/settings/repository-filter";
import {
  automationsForOwner,
  installationForOwner,
} from "@/lib/settings/owner-automations";
import { timeAgo } from "@/lib/observability/formatters";
import type { Repo } from "@/lib/types";
import { NotConnectedRepositories } from "./not-connected-repositories";
import { ConfirmRemoveButton, RepositoryRow } from "./repository-row";
import { RepositoryOwnerGroup } from "./repository-owner-group";
import { useRepositoryAdmin } from "./use-repository-admin";
import { useRepositoryContext } from "./use-repository-context";
import { SkeletonList } from "@/components/skeleton-list";

/**
 * Settings home for connected repositories: GitHub sync, project settings,
 * remove and restore repositories, and a link to sandbox management.
 * Repositories are grouped by GitHub owner; ones without a GitHub App
 * installation are listed apart. Day-to-day repo work lives in Command Center.
 */
export function RepositoriesSection() {
  const { scope } = useParams<{ scope: string }>();
  const admin = useRepositoryAdmin();
  const { user } = useUser();
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("all");
  const [showRemoved, setShowRemoved] = useState(false);
  const [settingsRepoId, setSettingsRepoId] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<ProjectSettingsTab>("env");

  const { inventory, notConnected } = useMemo(
    () => splitByAppConnection(admin.repos),
    [admin.repos]
  );
  const owners = useMemo(
    () => [...new Set(inventory.map(repoOwner))].sort(),
    [inventory]
  );
  const { query, connected, removed, ownerRepos } = useMemo(
    () => ({
      ...filterRepositories(inventory, { owner, search }),
      ownerRepos: activeOwnerRepos(inventory, owner),
    }),
    [inventory, owner, search]
  );
  const selfLogin = user?.github_username;
  const groups = useMemo(
    () => groupRepositoriesByOwner(connected, selfLogin),
    [connected, selfLogin]
  );
  const context = useRepositoryContext();
  const groupDetails = useMemo(
    () =>
      groups.map((group) => {
        // Judge the owner by all its connected repositories, not the search.
        const ownerAll = activeOwnerRepos(inventory, group.owner);
        const installation = installationForOwner(
          group.owner,
          ownerAll,
          context.installationsById
        );
        return {
          ...group,
          manageUrl: installation?.manage_url ?? null,
          automations: installation
            ? automationsForOwner(
                context.automations,
                ownerAll,
                // Same fallback as the access link's scope label.
                installation.target_type || installation.account_type
              )
            : [],
        };
      }),
    [groups, inventory, context]
  );
  const notConnectedRepos = notConnected.filter((repo) => !repo.is_hidden);
  const { removalProgress } = admin;
  const removingLabel = removalProgress
    ? `Removing ${removalProgress.done}/${removalProgress.total}…`
    : null;
  const openSettings = (repo: Repo) => {
    setSettingsTab("env");
    setSettingsRepoId(repo.id);
  };
  const renderRow = (repo: Repo, label?: string) => (
    <RepositoryRow
      key={repo.id}
      repo={repo}
      label={label}
      pending={admin.pendingIds.has(repo.id)}
      onToggle={(item) => void admin.toggleHidden(item)}
      onOpenSettings={openSettings}
    />
  );
  const { githubSetup } = admin;

  return (
    <>
      <PageHead
        title="Repositories"
        description="Repositories the Mogplex GitHub App can see, grouped by owner."
        keepActions
        actions={
          <>
            {context.lastSyncedAt ? (
              <span
                className="app-meta"
                title={new Date(context.lastSyncedAt).toLocaleString()}
              >
                Last synced {timeAgo(context.lastSyncedAt)}
              </span>
            ) : null}
            <Button asChild variant="ghost" size="sm">
              <Link href={scopedHref(scope, "/sandboxes")}>Manage sandboxes</Link>
            </Button>
            {githubSetup.canSyncRepos ? (
              <Button
                type="button"
                size="sm"
                disabled={admin.syncing}
                onClick={() =>
                  void admin
                    .sync()
                    .then(() => context.refreshInstallations())
                    .catch(() => undefined)
                }
              >
                {admin.syncing ? "Syncing…" : "Sync GitHub"}
              </Button>
            ) : githubSetup.primaryAction ? (
              <Button asChild size="sm">
                <a
                  href={githubSetup.primaryAction.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackActivation("github_connect_started", {
                      source: "settings_repositories",
                      connection_mode:
                        githubSetup.primaryAction?.kind === "connect" ? "oauth" : "app",
                    })
                  }
                >
                  {githubSetup.primaryAction.label}
                </a>
              </Button>
            ) : null}
          </>
        }
      >
        <Toolbar>
          <SearchField
            label="Search repositories"
            value={search}
            onChange={setSearch}
            placeholder="Search repositories…"
          />
          {owners.length > 1 ? (
            <SelectField
              label="Owner"
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            >
              <option value="all">All owners</option>
              {owners.map((login) => (
                <option key={login} value={login}>
                  {login}
                </option>
              ))}
            </SelectField>
          ) : null}
          {owner !== "all" && ownerRepos.length > 0 ? (
            <ConfirmRemoveButton
              label={removingLabel ?? `Remove all from ${owner}`}
              ariaLabel={`Remove all from ${owner}`}
              title={`Remove all ${ownerRepos.length} ${ownerRepos.length === 1 ? "repository" : "repositories"} from ${owner}?`}
              confirmLabel={`Remove ${ownerRepos.length} ${ownerRepos.length === 1 ? "repository" : "repositories"}`}
              disabled={admin.removingOwner}
              onConfirm={() =>
                void admin.removeRepos(ownerRepos, `Hidden from ${owner}.`)
              }
            />
          ) : null}
          {removed.length > 0 ? (
            <Chip
              className="ml-auto"
              pressed={showRemoved}
              onClick={() => setShowRemoved((current) => !current)}
            >
              {showRemoved ? "Hide removed" : `Show removed (${removed.length})`}
            </Chip>
          ) : null}
        </Toolbar>
      </PageHead>
      {admin.syncError ? (
        <SettingsNote role="alert" tone="bad" lead={<StatusDot tone="bad" />}>
          {admin.syncError}
        </SettingsNote>
      ) : null}

      {admin.loadError ? (
        <SettingsNote role="alert" tone="bad" lead={<StatusDot tone="bad" />} className="mt-4">
          {admin.loadError}
        </SettingsNote>
      ) : admin.isLoading ? (
        <SkeletonList label="Loading repositories" rowClassName="h-11 rounded-lg" className="mt-4" />
      ) : (
        connected.length === 0 ? (
          <SettingsCard className="mt-4">
            <EmptyState
              title={query || owner !== "all" ? "No connected repositories match." : "No connected repositories yet."}
              text={query || owner !== "all" ? "Clear the search or pick another owner." : "Sync GitHub to import them."}
            />
          </SettingsCard>
        ) : (
          <div aria-label="Connected repositories" role="region">
            {groupDetails.map(
              (group) => (
                <RepositoryOwnerGroup
                  key={group.owner}
                  owner={group.owner}
                  count={group.repos.length}
                  manageUrl={group.manageUrl}
                  automations={group.automations}
                  automationsHref={scopedHref(scope, "/automations")}
                >
                  {group.repos.map((repo) =>
                    renderRow(repo, repo.name || repo.full_name)
                  )}
                </RepositoryOwnerGroup>
              )
            )}
          </div>
        )
      )}

      {/* Filters narrow the connected list only, so the card (and its
          Remove all over every not-connected repository) waits until they clear. */}
      {!admin.isLoading &&
      !admin.loadError &&
      !query &&
      owner === "all" &&
      notConnectedRepos.length > 0 ? (
        <NotConnectedRepositories
          repos={notConnectedReasons(
            notConnectedRepos,
            admin.repos,
            context.installedOwners
          )}
          removing={admin.removingOwner}
          removingLabel={removingLabel}
          onRemoveAll={() =>
            void admin.removeRepos(
              notConnectedRepos,
              "Hidden repositories without the GitHub App."
            )
          }
        />
      ) : null}

      {showRemoved && removed.length > 0 ? (
        <SettingsSection
          title="Removed repositories"
          count={removed.length}
          description="Hidden from Command Center and project pickers. Restore one to bring it back."
        >
          <SettingsCard as="ul" aria-label="Removed repositories">
            {removed.map((repo) => renderRow(repo))}
          </SettingsCard>
        </SettingsSection>
      ) : null}

      {/* Control mounts this provider in its shell; Settings needs its own
          for the drawer's restart action. */}
      <SandboxLaunchProvider>
        <ProjectSettingsDrawer
          repoId={settingsRepoId}
          tab={settingsTab}
          onTabChange={setSettingsTab}
          onClose={() => setSettingsRepoId(null)}
        />
      </SandboxLaunchProvider>
    </>
  );
}
