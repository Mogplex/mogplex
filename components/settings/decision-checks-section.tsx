"use client";

import { useState } from "react";
import useSWR from "swr";
import {
  SettingsCard,
  SettingsDl,
  SettingsDlItem,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Switch } from "@/components/ui/switch";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { DecisionChecksResponse } from "@/lib/decisions/account-setting-handlers";

type DecisionChecksSectionProps = {
  /** `/api/settings/decision-checks` or the team's equivalent. */
  endpoint: string;
  /** Who the choice covers, for the caption. */
  audience: "team" | "personal";
};

const CAPTIONS: Record<DecisionChecksSectionProps["audience"], string> = {
  team: "Applies to everyone's work in this team. Only an owner or admin can change it.",
  personal:
    "Applies to your work outside a team. Each team has its own setting.",
};

/**
 * One switch for the whole decision layer. The copy says what is sent and
 * what stops working, because turning it off also removes a safety check.
 */
export function DecisionChecksSection({
  endpoint,
  audience,
}: DecisionChecksSectionProps) {
  const { data, error, mutate } = useSWR<DecisionChecksResponse>(
    endpoint,
    (url: string) =>
      fetchJsonObject<DecisionChecksResponse>(url, "Unable to load run checks")
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const canManage = data?.viewer.canManage === true;

  async function save(enabled: boolean) {
    if (!data) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await fetchJsonObject<DecisionChecksResponse>(
        endpoint,
        "Unable to save run checks",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled }),
        }
      );
      await mutate(saved, { revalidate: false });
    } catch (cause) {
      setSaveError(
        cause instanceof Error ? cause.message : "Unable to save run checks"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSection title="Run checks" description={CAPTIONS[audience]}>
      <SettingsCard>
        <SettingsRow
          label="Check agent work as it runs"
          description="A change reaches runs in progress within 30 seconds."
          end={
            <Switch
              aria-label="Run checks"
              checked={data?.enabled ?? false}
              disabled={!data || !canManage || saving}
              onCheckedChange={(checked) => void save(checked)}
            />
          }
        />
        <SettingsDl>
          <SettingsDlItem term="What it does">
            A small model checks agent work as it runs. It pauses destructive
            commands for your approval, catches commands that report success
            but failed, and flags final claims that the tool results do not
            support. It also answers Classify nodes in automations.
          </SettingsDlItem>
          <SettingsDlItem term="What is sent">
            Short excerpts of commands, tool output, and the agent&apos;s final
            message. Also your request, the memories loaded for it, and
            summaries of the skills available to it. Secrets are removed.
          </SettingsDlItem>
          <SettingsDlItem term="When it is off">
            Nothing is sent. Destructive commands do not pause through this
            check, and Classify nodes fail instead of choosing a branch.
          </SettingsDlItem>
        </SettingsDl>
        {error ? (
          <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
            Unable to load this setting.
          </SettingsNote>
        ) : null}
        {saveError ? (
          <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />} role="alert">
            {saveError}
          </SettingsNote>
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}
