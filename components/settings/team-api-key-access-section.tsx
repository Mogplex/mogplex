"use client";

import { useState } from "react";
import useSWR from "swr";
import { SettingsNote, SettingsSection } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import {
  ApiKeyAccessOptions,
  type ApiKeyAccessOption,
} from "@/components/settings/api-key-access-options";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { ApiKeyAccess } from "@/lib/mogplex-api/key-access";

type TeamApiKeyAccessResponse = {
  access: ApiKeyAccess;
  viewer: { canManage: boolean };
};

/** The team owner's two choices, for every member's keys on this team. */
const TEAM_ACCESS_OPTIONS: readonly ApiKeyAccessOption[] = [
  {
    value: "full",
    label: "Each key's own access",
    description:
      "A member's key can do what its owner allows. Full-access keys can start runs and sandboxes on this team's repositories directly.",
  },
  {
    value: "automations",
    label: "Automations only",
    description:
      "Every member's key starts work on this team's repositories only by triggering an automation that has an API trigger, whatever the key allows. Signing in to Mogplex, and the CLI or MCP clients logged in with OAuth, are not affected.",
  },
];

/**
 * Whether members' Mogplex API keys may act directly on the team's
 * repositories. Only a team owner can change it; everyone else sees it.
 */
export function TeamApiKeyAccessSection({ teamId }: { teamId: string }) {
  const endpoint = `/api/teams/${teamId}/api-key-access`;
  const { data, error, mutate } = useSWR<TeamApiKeyAccessResponse>(
    endpoint,
    (url: string) =>
      fetchJsonObject<TeamApiKeyAccessResponse>(
        url,
        "Unable to load API key access"
      )
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const canManage = data?.viewer.canManage === true;

  async function save(access: ApiKeyAccess) {
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await fetchJsonObject<TeamApiKeyAccessResponse>(
        endpoint,
        "Unable to save API key access",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access }),
        }
      );
      await mutate(saved, { revalidate: false });
    } catch (cause) {
      setSaveError(
        cause instanceof Error ? cause.message : "Unable to save API key access"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSection
      title="Mogplex API keys"
      description="Applies to every member's Mogplex keys on this team's repositories. Only a team owner can change it."
    >
      <ApiKeyAccessOptions
        idPrefix={`team-${teamId}-key-access`}
        label="Mogplex API key access for this team"
        options={TEAM_ACCESS_OPTIONS}
        value={data?.access ?? "full"}
        onChange={(access) => void save(access)}
        disabled={!data || !canManage || saving}
      />
      {error ? (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />} className="mt-2">
          Unable to load this setting.
        </SettingsNote>
      ) : null}
      {saveError ? (
        <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />} className="mt-2">
          {saveError}
        </SettingsNote>
      ) : null}
    </SettingsSection>
  );
}
