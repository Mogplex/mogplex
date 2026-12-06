"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Refresh } from "iconoir-react";
import { SearchField, SelectField, Toolbar } from "@/components/kit/controls";
import { EmptyState } from "@/components/kit/empty-state";
import { PageHead } from "@/components/kit/page-head";
import { SettingsCard, SettingsNote, SettingsSection } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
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
import "./repositories.css";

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
  // The toggle keeps its state across filters; it only reads as on while
  // the filters leave something removed to show.
  const showingRemoved = showRemoved && removed.length > 0;
  /**
   * Sync GitHub (or the GitHub App setup step when sync is not possible yet):
   * a primary pill in the page head on desktop, a full-width 40px secondary
   * pill under the toolbar on a phone, where the head's actions hide.
   */
  const syncAction = (placement: "default" | "phone") => {
    const phone = placement === "phone";
    const variant = phone ? "secondary" : "default";
    // Tailwind utilities, so they outrank the button's own height and display.
    const className = phone ? "w-full max-lg:h-10 lg:hidden" : undefined;
    if (githubSetup.canSyncRepos) {
      return (
        <Button
          type="button"
          size="sm"
          variant={variant}
          className={className}
          disabled={admin.syncing}
          onClick={() =>
            void admin
              .sync()
              .then(() => context.refreshInstallations())
              .catch(() => undefined)
          }
        >
          <Refresh aria-hidden="true" className="size-3.5" />
          {admin.syncing ? "Syncing…" : "Sync GitHub"}
        </Button>
      );
    }
    const action = githubSetup.primaryAction;
    if (!action) return null;
    return (
      <Button asChild size="sm" variant={variant} className={className}>
        <a
          href={action.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackActivation("github_connect_started", {
              source: "settings_repositories",
              connection_mode: action.kind === "connect" ? "oauth" : "app",
            })
          }
        >
          {action.label}
        </a>
      </Button>
    );
  };

  return (
    <>
      <PageHead
        title="Repositories"
        description="Repositories Mogplex can work on, grouped by GitHub owner. Day-to-day repo work lives in Command Center."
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
            {syncAction("default")}
          </>
        }
      />
      <Toolbar className="set-repos-toolbar">
        <SearchField
          label="Search repositories"
          value={search}
          onChange={setSearch}
          placeholder="Search repositories…"
        />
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
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="set-repos-removed-toggle"
          aria-pressed={showingRemoved}
          disabled={removed.length === 0}
          onClick={() => setShowRemoved((current) => !current)}
        >
          {showingRemoved ? "Hide removed" : `Show removed (${removed.length})`}
        </Button>
        {syncAction("phone")}
      </Toolbar>
      {admin.syncError ? (
        <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />}>
          {admin.syncError}
        </SettingsNote>
      ) : null}

      {admin.loadError ? (
        <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />} className="mt-4">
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
                  expanded={Boolean(query)}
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

      {showingRemoved ? (
        <SettingsSection
          title="Removed repositories"
          count={removed.length}
          description="Hidden from Command Center and project pickers. Nothing changed on GitHub."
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
