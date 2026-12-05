import { notFound } from "next/navigation";
import { Page } from "@/components/kit/page-head";
import { getScopeContext } from "@/lib/scope-context";
import { PERSONAL_SETTINGS, TEAM_SETTINGS } from "@/lib/settings-navigation";
import { TeamSettingsClient } from "@/components/settings/team-settings-client";
import { TeamsListSection } from "@/components/settings/teams-list-section";
import { CliApiKeysSection } from "@/components/settings/cli-api-keys-section";
import { RepositoriesSection } from "@/components/settings/repositories-section";
import { PersonalAccountPage } from "../_components/personal-account-page";
import { ProviderKeysPage } from "../_components/provider-keys-page";
import { CommitSigningSection } from "../_components/commit-signing-section";

export default async function SettingsSectionPage({ params }: {
  params: Promise<{ section: string }>;
}) {
  const [{ section }, scope] = await Promise.all([params, getScopeContext()]);
  const items = scope.kind === "team" ? TEAM_SETTINGS : PERSONAL_SETTINGS;
  const item = items.find((entry) => entry.id === section);
  if (!item) notFound();

  // Every section renders its own page head: the copy and the primary action
  // depend on the data it loads.
  if (section === "repositories") {
    return (
      <Page narrow className="app-set-page">
        <RepositoriesSection />
      </Page>
    );
  }

  if (scope.kind === "team") {
    // Billing and MCP have static route segments; this page owns the other sections.
    if (section !== "members" && section !== "keys" && section !== "models" && section !== "audit") notFound();
    // Keyed by team so typed keys and status notes never follow a scope switch.
    return <TeamSettingsClient key={scope.teamId} teamId={scope.teamId} teamSlug={scope.slug} section={section} />;
  }

  return (
    <Page narrow className="app-set-page">
      {section === "account" && <PersonalAccountPage />}
      {section === "teams" && <TeamsListSection />}
      {section === "keys" && <ProviderKeysPage />}
      {section === "mogplex-keys" && <CliApiKeysSection />}
      {section === "commit-signing" && <CommitSigningSection />}
    </Page>
  );
}
