"use client"

import type { ComponentProps } from "react"
import { OpenNewWindow, Plus } from "iconoir-react"
import { Chip } from "@/components/kit/controls"
import { SettingsAvatar, SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import type { StatusTone } from "@/components/kit/status-dot"
import { SettingsStatus } from "@/components/settings/settings-status"
import { Button } from "@/components/ui/button"
import type { GithubAccountRow } from "@/lib/github-account-rows"
import { scopeInitial } from "@/lib/scope-initials"

type NextStep = {
  title: string
  description: string
  href: string
  label: string
}

type AccountSectionProps = {
  isLoading: boolean
  user: {
    github_state?: string | null
    github_connected?: boolean
    github_username?: string | null
    github_status_label?: string | null
    github_status_detail?: string | null
  } | null
  githubPrimaryAction: { label: string; href: string } | null
  showGithubAddInstallAction: boolean
  nextStep: NextStep | null
  trackConnectionStart: (provider: "github", source: string) => void
  githubInstallationsLoadError: string | null
  githubAccounts: GithubAccountRow[]
}

function connectionSummary(connection: GithubAccountRow["connection"]) {
  if (!connection) return " · Not connected"
  if (connection.syncedRepoCount === null) return " · Connected"
  if (connection.syncedRepoCount === 0) return " · Connected, no repos synced yet"
  return ` · ${connection.syncedRepoCount} repo${connection.syncedRepoCount === 1 ? "" : "s"} in Mogplex`
}

function statusTone(user: AccountSectionProps["user"]): StatusTone {
  if (user?.github_state === "app_installed_with_synced_repos") return "ok"
  if (user?.github_connected) return "warn"
  return "empty"
}

/**
 * "Connect another account": the header action on desktop and the accounts
 * card's last row on a phone share one link and one tracking source.
 */
function AddInstallLink({
  testId,
  trackConnectionStart,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick"> & {
  testId: string
  trackConnectionStart: AccountSectionProps["trackConnectionStart"]
}) {
  return (
    <a
      {...props}
      href="/api/auth/github"
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackConnectionStart("github", "settings_github_add_install")}
      data-testid={testId}
    >
      <Plus aria-hidden className="size-3.5" />
      Connect another account
    </a>
  )
}

function GithubAccountItem({
  account,
  trackConnectionStart,
}: {
  account: GithubAccountRow
  trackConnectionStart: AccountSectionProps["trackConnectionStart"]
}) {
  const { connection } = account
  const preview = connection && connection.repoPreview.length > 0
    ? ` · ${connection.repoPreview.join(", ")}${connection.moreRepoCount > 0 ? ` +${connection.moreRepoCount} more` : ""}`
    : ""
  return (
    <SettingsRow
      as="li"
      data-testid="settings-github-account"
      lead={<SettingsAvatar name={account.login} icon={scopeInitial(account.login)} />}
      label={account.login}
      description={`${account.kind}${connectionSummary(connection)}${preview}`}
      end={
        !connection ? (
          <Button asChild variant="secondary" size="sm">
            <a
              href="/api/auth/github"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackConnectionStart("github", "settings_github_owner_install")}
            >
              Connect
            </a>
          </Button>
        ) : connection.manageUrl ? (
          <Button asChild variant="ghost" size="sm">
            <a href={connection.manageUrl} target="_blank" rel="noreferrer">
              <span className="max-lg:sr-only">Manage on GitHub</span>
              <OpenNewWindow aria-hidden="true" />
            </a>
          </Button>
        ) : connection.syncedRepoCount !== null ? (
          <span className="app-meta whitespace-normal text-right">
            Manage in GitHub settings unavailable until installation metadata is refreshed
          </span>
        ) : undefined
      }
    />
  )
}

export function AccountSection({
  isLoading,
  user,
  githubPrimaryAction,
  showGithubAddInstallAction,
  nextStep,
  trackConnectionStart,
  githubInstallationsLoadError,
  githubAccounts,
}: AccountSectionProps) {
  const showActions = !isLoading && (githubPrimaryAction || showGithubAddInstallAction)
  return (
    <SettingsSection
      title="GitHub"
      aside={
        <Chip>
          <SettingsStatus tone={statusTone(user)} />
          {user?.github_status_label || (isLoading ? "Loading..." : "Required")}
        </Chip>
      }
      description="Mogplex works on repositories in the GitHub accounts connected here. To connect an account, install the Mogplex app on it. Only an owner can connect an organization."
      actions={
        showActions ? (
          <>
            {githubPrimaryAction && (
              <Button asChild variant={nextStep ? "default" : "secondary"} size="sm">
                <a
                  href={githubPrimaryAction.href}
                  {...(githubPrimaryAction.href === "/api/auth/github" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  onClick={() => {
                    if (githubPrimaryAction.href === "/api/auth/github") {
                      trackConnectionStart("github", "settings_github_card")
                    }
                  }}
                  data-testid="settings-github-connect"
                >
                  {githubPrimaryAction.label}
                </a>
              </Button>
            )}
            {showGithubAddInstallAction && (
              // On a phone this moves to the last row of the accounts card.
              <Button
                asChild
                variant="secondary"
                size="sm"
                className={githubAccounts.length > 0 ? "max-lg:hidden" : undefined}
              >
                <AddInstallLink testId="settings-github-add-install" trackConnectionStart={trackConnectionStart} />
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      {githubAccounts.length > 0 && (
        <SettingsCard as="ul" aria-label="GitHub accounts">
          {githubAccounts.map((account) => (
            <GithubAccountItem key={account.key} account={account} trackConnectionStart={trackConnectionStart} />
          ))}
          {showGithubAddInstallAction && !isLoading && (
            <li className="app-set-row lg:hidden">
              <Button asChild variant="secondary" className="h-10 w-full">
                <AddInstallLink testId="settings-github-add-install-row" trackConnectionStart={trackConnectionStart} />
              </Button>
            </li>
          )}
        </SettingsCard>
      )}

      {githubInstallationsLoadError && (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
          {githubInstallationsLoadError}
        </SettingsNote>
      )}

      {nextStep && (
        <SettingsNote
          lead={<SettingsStatus tone="info" />}
          actions={
            <Button asChild size="sm">
              <a
                href={nextStep.href}
                onClick={() => {
                  if (nextStep.href === "/api/auth/github") {
                    trackConnectionStart("github", "settings_next_step")
                  }
                }}
              >
                {nextStep.label}
              </a>
            </Button>
          }
        >
          <b>{nextStep.title}</b> {nextStep.description}
        </SettingsNote>
      )}
    </SettingsSection>
  )
}
