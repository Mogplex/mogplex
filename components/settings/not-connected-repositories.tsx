"use client";

import { SettingsCard, SettingsRow, SettingsSection } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import type { NotConnectedReason } from "@/lib/settings/repository-filter";
import type { Repo } from "@/lib/types";
import { ConfirmRemoveButton } from "./repository-row";

const noun = (count: number) => (count === 1 ? "repository" : "repositories");

const REASON_LABEL: Record<NotConnectedReason, string> = {
  not_selected: "not selected in the GitHub App's repository access",
  not_installed: "GitHub App not installed for this owner",
};

/**
 * Repositories the GitHub App doesn't cover, kept out of the main list: either
 * the App isn't installed for their owner, or the installation's repository
 * selection leaves them out. They came from the legacy OAuth sync of every
 * repository the account could see; GitHub sends Mogplex no webhooks for them,
 * and the rest of the app hides them once any repository is covered (see
 * `visibleScopedRepos`).
 */
export function NotConnectedRepositories({
  repos,
  removing,
  removingLabel,
  onRemoveAll,
}: {
  repos: Array<{ repo: Repo; reason: NotConnectedReason }>;
  removing: boolean;
  /** Progress text shown on the button while a removal runs. */
  removingLabel: string | null;
  onRemoveAll: () => void;
}) {
  const count = repos.length;
  return (
    <SettingsSection
      aria-label="Not connected repositories"
    >
      <SettingsCard>
        <SettingsRow
          top
          stack
          lead={<SettingsStatus tone="warn" />}
          label={`${count} ${noun(count)} not connected`}
          description="An older GitHub sign-in imported these, and the Mogplex GitHub App doesn't cover them, so PR reviews and automations never run there and they don't appear anywhere else in Mogplex."
          end={
            <ConfirmRemoveButton
              label={removingLabel ?? "Remove all"}
              ariaLabel="Remove all not-connected repositories"
              title={`Remove ${count} not-connected ${noun(count)}?`}
              confirmLabel={`Remove ${count} ${noun(count)}`}
              description="Nothing changes on GitHub. They stay hidden. Once the GitHub App covers them (install it for the owner, or add them to an existing installation's repository access) and you sync, you can restore them from Show removed."
              disabled={removing}
              variant="secondary"
              onConfirm={onRemoveAll}
            />
          }
        />
        <ul aria-label="Not connected repositories list" className="set-repos-nc-list">
          {repos.map(({ repo, reason }) => (
            <li key={repo.id} className="set-repos-nc">
              <span>
                <span className="set-repos-nc-name">{repo.full_name}</span>
                {" · "}
                {REASON_LABEL[reason]}
              </span>
            </li>
          ))}
        </ul>
      </SettingsCard>
    </SettingsSection>
  );
}
