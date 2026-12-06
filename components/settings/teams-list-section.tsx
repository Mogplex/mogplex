"use client"

import Link from "next/link"
import { Group, NavArrowRight, Plus } from "iconoir-react"
import { useMemberships } from "@/hooks/use-memberships"
import { Chip } from "@/components/kit/controls"
import { EmptyState } from "@/components/kit/empty-state"
import { PageHead } from "@/components/kit/page-head"
import { SettingsAvatar, SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import { SettingsStatus } from "@/components/settings/settings-status"
import { Button } from "@/components/ui/button"
import { formatTeamRole } from "@/lib/team-role-label"
import { scopedHref } from "@/lib/scoped-href"
import { scopeInitial } from "@/lib/scope-initials"
import { SkeletonList } from "@/components/skeleton-list"

/** Hoisted so the phone chrome store keeps one element (hooks/use-shell-chrome.ts). */
const createTeam = (
  <Button asChild size="sm">
    <Link href="/new/team">
      <Plus aria-hidden="true" />
      Create team
    </Link>
  </Button>
)

/**
 * Personal Settings → Teams: one row per team. Members, keys, models, and
 * billing are managed on the team's own Settings pages, so this list only
 * links there instead of embedding a second copy of those controls.
 */
export function TeamsListSection() {
  const { memberships, isLoading, error } = useMemberships()
  const teams = memberships.teams

  return (
    <>
      <PageHead
        title="Teams"
        description="Open a team to manage its members, keys, models, and billing."
        actions={createTeam}
        phoneAction={createTeam}
      />
      <SettingsSection title="Your teams" count={teams.length > 0 ? teams.length : undefined}>
        {error && (
          <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>Unable to load teams.</SettingsNote>
        )}

        {!error && isLoading && teams.length === 0 && (
          <SkeletonList label="Loading teams" rows={2} rowClassName="h-11 rounded-lg" />
        )}

        {!error && !isLoading && teams.length === 0 && (
          <SettingsCard>
            <EmptyState
              icon={<Group aria-hidden="true" />}
              title="No teams yet"
              text="Create a team to invite collaborators and share resources."
            />
          </SettingsCard>
        )}

        {teams.length > 0 && (
          <SettingsCard as="ul" aria-label="Teams">
            {teams.map((team) => (
              <li key={team.id}>
                <SettingsRow
                  href={scopedHref(team.slug, "/settings/members")}
                  nowrap
                  lead={<SettingsAvatar name={team.name} src={team.iconUrl} icon={scopeInitial(team.name)} />}
                  label={team.name}
                  description={team.memberCount === undefined ? `/${team.slug}` : `/${team.slug} · ${team.memberCount} ${team.memberCount === 1 ? "member" : "members"}`}
                  end={
                    <>
                      <Chip>{formatTeamRole(team.role)}</Chip>
                      <NavArrowRight aria-hidden="true" className="size-3.5 text-[var(--text-4)]" />
                    </>
                  }
                />
              </li>
            ))}
          </SettingsCard>
        )}
      </SettingsSection>
    </>
  )
}
