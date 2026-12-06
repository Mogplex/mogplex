"use client";

import { Fragment, useState } from "react";
import { Plus } from "iconoir-react";
import {
  SettingsCard,
  SettingsForm,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import type { Provider } from "@/lib/vault";
import { PROVIDERS, type TeamKeysResponse } from "./team-settings-types";

type KeysTabContentProps = {
  keysError: Error | undefined;
  canManageKeys: boolean;
  busyKey: string | null;
  configuredProviders: Set<Provider>;
  /** Saved keys with their hint and last saver, for the row descriptions. */
  keys?: TeamKeysResponse["keys"];
  keyInputs: Record<string, string>;
  setKeyInputs: (fn: (current: Record<string, string>) => Record<string, string>) => void;
  /** Resolves true when the key was stored. */
  saveProviderKey: (provider: Provider) => Promise<boolean>;
  deleteProviderKey: (provider: Provider) => void;
};

export function KeysTabContent({
  keysError,
  canManageKeys,
  busyKey,
  configuredProviders,
  keys,
  keyInputs,
  setKeyInputs,
  saveProviderKey,
  deleteProviderKey,
}: KeysTabContentProps) {
  const [editing, setEditing] = useState<Provider | null>(null);
  // Keep the form and the typed value in view until the server accepts the key.
  async function saveKey(provider: Provider) {
    if (await saveProviderKey(provider)) setEditing(null);
  }
  const configuredCount = PROVIDERS.filter((provider) =>
    configuredProviders.has(provider.id)
  ).length;
  return (
    <SettingsSection
      title="Team keys"
      description="Shared provider keys are preferred over personal keys inside this team."
      meta={`${configuredCount} of ${PROVIDERS.length} set`}
    >
      {keysError && (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
          Unable to load keys.
        </SettingsNote>
      )}
      <SettingsCard>
        {PROVIDERS.map((provider) => {
          const configured = configuredProviders.has(provider.id);
          const busy = busyKey === `key:${provider.id}`;
          const open = editing === provider.id;
          return (
            <Fragment key={provider.id}>
              <SettingsRow
                stack
                lead={<SettingsStatus tone={configured ? "ok" : "empty"} />}
                label={provider.label}
                description={
                  configured ? (
                    <SetKeyDescription saved={keys?.find((key) => key.provider === provider.id)} />
                  ) : (
                    "Not set · members' personal keys are used"
                  )
                }
                end={
                  canManageKeys ? (
                    configured ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-expanded={open}
                          disabled={busy}
                          onClick={() => setEditing(open ? null : provider.id)}
                        >
                          Replace
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void deleteProviderKey(provider.id)}
                        >
                          {busy ? "..." : "Remove"}
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-expanded={open}
                        disabled={busy}
                        onClick={() => setEditing(open ? null : provider.id)}
                      >
                        <Plus aria-hidden="true" />
                        Add key
                      </Button>
                    )
                  ) : undefined
                }
              />
              {open && canManageKeys && (
                <SettingsForm attach>
                  <PasswordInput
                    label={`${provider.label} API key`}
                    containerClassName="min-w-0 flex-1"
                    type="password"
                    autoFocus
                    previewable={!configured || !!keyInputs[provider.id]}
                    value={keyInputs[provider.id] ?? ""}
                    onChange={(event) =>
                      setKeyInputs((current) => ({
                        ...current,
                        [provider.id]: event.target.value,
                      }))
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && keyInputs[provider.id]?.trim()) {
                        void saveKey(provider.id);
                      }
                    }}
                    placeholder={provider.placeholder}
                    className="app-input h-8 w-full font-mono"
                  />
                  <span className="app-set-form-actions">
                    <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8"
                      disabled={busy || !keyInputs[provider.id]?.trim()}
                      onClick={() => void saveKey(provider.id)}
                    >
                      {busy ? "Saving…" : "Save key"}
                    </Button>
                  </span>
                </SettingsForm>
              )}
            </Fragment>
          );
        })}
      </SettingsCard>
    </SettingsSection>
  );
}

const formatUpdated = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(iso)
  );

/** "Set for this team · vck_…71b0 · Updated Nov 30, 2026 by Marcus Chen". */
function SetKeyDescription({ saved }: { saved?: TeamKeysResponse["keys"][number] }) {
  return (
    <>
      Set for this team
      {saved?.hint && (
        <>
          {" · "}
          <span className="font-mono">{saved.hint}</span>
        </>
      )}
      {saved?.updated_at &&
        ` · Updated ${formatUpdated(saved.updated_at)}${saved.updated_by ? ` by ${saved.updated_by}` : ""}`}
    </>
  );
}
