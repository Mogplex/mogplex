"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import { Field } from "@/components/kit/controls";
import {
  SettingsCard,
  SettingsForm,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { fetchTeamSettingsJson } from "./team-settings-helpers";

type JoinSetting = {
  enabled: boolean;
  domain: string | null;
  eligibleDomain: string | null;
  viewer: { canManage: boolean };
};

export function TeamJoinSettings({ teamId }: { teamId: string }) {
  const endpoint = `/api/teams/${teamId}/signup-domain`;
  const { data, error, mutate } = useSWR<JoinSetting>(endpoint, (url: string) =>
    fetchTeamSettingsJson<JoinSetting>(teamId, url)
  );
  const { mutate: mutateCache } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function save(url: string, method: string, body: unknown) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(url, { method,
        headers: getActiveTeamRequestHeaders({ "Content-Type": "application/json" }, teamId),
        body: JSON.stringify(body) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save.");
      if (method === "PATCH") {
        await mutate(payload, { revalidate: false });
        setMessage("Team access saved.");
      } else {
        setEmail("");
        await mutateCache(`/api/teams/${teamId}/members`);
        setMessage("Member added with Developer access.");
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }

  const domain = data?.domain || (data?.viewer.canManage ? data.eligibleDomain : null);
  const canEnable = Boolean(data?.eligibleDomain && (!data.domain || data.domain === data.eligibleDomain));
  const switchId = `domain-join-${teamId}`;
  const hints = [
    "A verified email is required. People join as Developers when they sign in. Subdomains need their own setting.",
    "Turn this off to stop future joins. Current members keep their access. Removed members cannot rejoin automatically.",
    data?.viewer.canManage && !data.eligibleDomain && !data.domain
      ? "Verify a work email to enable this setting. Shared email services are not supported."
      : null,
    data?.viewer.canManage && data.domain && !data.enabled && !canEnable
      ? `Use a verified @${data.domain} email to turn this on.`
      : null,
  ].filter((hint): hint is string => hint !== null);

  return (
    <SettingsSection
      title="Let teammates join"
      description="Add an existing account or let people with your work email domain join automatically."
    >
      {error && (
        <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />}>
          Unable to load this setting.
        </SettingsNote>
      )}
      <SettingsCard>
        <SettingsRow
          top
          label={
            <label htmlFor={switchId} className="cursor-pointer">
              Allow people from {domain ? `@${domain}` : "this email domain"} to join
            </label>
          }
          description={hints.map((hint) => (
            <span key={hint} className="block">{hint}</span>
          ))}
          end={
            <Switch id={switchId} checked={data?.enabled === true}
              disabled={!data || Boolean(error) || busy || !data.viewer.canManage || (!data.enabled && !canEnable)}
              onCheckedChange={(enabled) => void save(endpoint, "PATCH", { enabled })} />
          }
        />
        {data?.viewer.canManage && (
          <SettingsForm>
            <Field
              label="Add someone who already signed up"
              help="Adds a verified account with Developer access. No invitation is needed."
            >
              <input id={`existing-member-${teamId}`} type="email" value={email}
                onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com"
                className="app-input w-full" />
            </Field>
            <span className="app-set-form-actions">
              <Button type="button" variant="secondary" size="sm" className="h-8" disabled={busy || !email.trim()}
                onClick={() => void save(`/api/teams/${teamId}/members/add`, "POST", { email, role: "developer" })}>Add member</Button>
            </span>
          </SettingsForm>
        )}
      </SettingsCard>
      {message && (
        <SettingsNote role="status" lead={<SettingsStatus tone="info" />}>
          {message}
        </SettingsNote>
      )}
    </SettingsSection>
  );
}
