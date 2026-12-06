"use client"

import { useCallback, useMemo } from "react"
import useSWR from "swr"
import { useUser } from "@/hooks/use-user"
import { fetchJsonArray, fetchJsonObject } from "@/lib/client-fetch"
import { DecisionChecksSection } from "@/components/settings/decision-checks-section"
import { PageHead } from "@/components/kit/page-head"
import { SettingsAvatar, SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import { SettingsStatus } from "@/components/settings/settings-status"
import { Button } from "@/components/ui/button"
import { trackActivation } from "@/lib/activation-tracking"
import { buildGithubAccountRows } from "@/lib/github-account-rows"
import { AccountSection } from "./account-section"
import type { GithubInstallationView, GithubOwnerTarget, SettingsView } from "./settings-types"

export function PersonalAccountPage() {
  const { user, isLoading, logout } = useUser()
  const { error: settingsError } = useSWR<SettingsView>(
    "/api/settings",
    (url: string) => fetchJsonObject<SettingsView>(url, "Failed to load settings"),
  )
  const settingsLoadError = settingsError ? "Unable to load settings preferences" : null
  const {
    data: githubInstallations,
    error: githubInstallationsError,
  } = useSWR<GithubInstallationView[]>(
    "/api/github/installations",
    (url: string) => fetchJsonArray<GithubInstallationView>(url, "Failed to load GitHub installations"),
  )
  const { data: githubOwnerTargets } = useSWR<GithubOwnerTarget[]>(
    user?.github_connected ? "/api/github/owners" : null,
    (url: string) => fetchJsonArray<GithubOwnerTarget>(url, "Failed to load GitHub accounts"),
  )
  const githubAccounts = useMemo(
    () => buildGithubAccountRows(githubInstallations ?? [], githubOwnerTargets ?? []),
    [githubInstallations, githubOwnerTargets],
  )
  const githubInstallationsLoadError = githubInstallationsError ? "Unable to load GitHub App installations" : null

  const githubPrimaryAction = useMemo(() => {
    if (user?.github_primary_action) return user.github_primary_action
    if (!user?.github_connected) {
      return {
        label: user?.github_app_available ? "Install GitHub App" : "Connect GitHub",
        href: "/api/auth/github",
      }
    }
    return null
  }, [user])

  const showGithubAddInstallAction = Boolean(
    user?.github_app_available &&
    user?.github_connected &&
    githubPrimaryAction?.href !== "/api/auth/github",
  )

  const nextStep = useMemo(() => {
    if (githubPrimaryAction) {
      const githubState = user?.github_state
      const title = githubState === "app_installed"
        ? "Sync repositories next"
        : githubState === "app_install_pending"
          ? "Complete the GitHub App install"
          : githubState === "oauth_connected"
            ? "Upgrade GitHub from OAuth to the App"
            : "Install GitHub App next"
      const description = githubState === "app_installed"
        ? "Sync the repositories your GitHub App installation covers in Settings → Repositories. They then show up in Command Center's project picker."
        : user?.github_status_detail || "GitHub powers repo sync, trigger coverage, and automation."
      return {
        title,
        description,
        href: githubPrimaryAction.href,
        label: githubPrimaryAction.label,
      }
    }

    if (!user?.github_connected) {
      return {
        title: user?.github_app_available ? "Install GitHub App next" : "Connect GitHub next",
        description: "GitHub is required to sync repositories into Mogplex.",
        href: "/api/auth/github",
        label: user?.github_app_available ? "Install GitHub App" : "Connect GitHub",
      }
    }

    return null
  }, [githubPrimaryAction, user])

  const trackConnectionStart = useCallback((provider: "github", source: string) => {
    if (provider === "github") {
      trackActivation("github_connect_started", {
        source,
        connection_mode: user?.github_app_available ? "app" : "oauth",
      })
    }
  }, [user?.github_app_available])

  const displayName = user?.name || user?.username || (isLoading ? "Loading account…" : "Account")
  const signedInAs = user?.email
    ? `Signed in as ${user.email}${user.github_username ? ` · GitHub ${user.github_username}` : ""}`
    : undefined

  return (
    <>
      <PageHead title="Account" description="Your sign-in, the GitHub accounts Mogplex works in, and run checks." />
      {settingsLoadError && (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />} className="mt-4">
          {settingsLoadError}
        </SettingsNote>
      )}
      <SettingsSection title="Profile">
        <SettingsCard>
          <SettingsRow
            lead={<SettingsAvatar name={displayName} src={user?.avatar_url} round />}
            label={displayName}
            description={signedInAs}
          />
        </SettingsCard>
      </SettingsSection>
      {/* Run checks stays above GitHub on purpose (Settings → Account, #723). */}
      <DecisionChecksSection endpoint="/api/settings/decision-checks" audience="personal" />
      <AccountSection
        isLoading={isLoading}
        user={user}
        githubPrimaryAction={githubPrimaryAction}
        showGithubAddInstallAction={showGithubAddInstallAction}
        nextStep={nextStep}
        trackConnectionStart={trackConnectionStart}
        githubInstallationsLoadError={githubInstallationsLoadError}
        githubAccounts={githubAccounts}
      />
      <SettingsSection title="Session">
        <SettingsCard>
          <SettingsRow
            label="Sign out"
            description={user?.email ? `Signed in as ${user.email} on this browser.` : "Signed in on this browser."}
            end={
              <Button type="button" variant="secondary" size="sm" onClick={() => void logout()}>
                Sign out
              </Button>
            }
          />
        </SettingsCard>
      </SettingsSection>
    </>
  )
}
