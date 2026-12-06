"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Copy, Key, Plus } from "iconoir-react";
import { useActionDialog } from "@/components/action-dialog-provider";
import { EmptyState } from "@/components/kit/empty-state";
import { PageHead } from "@/components/kit/page-head";
import {
  SettingsCard,
  SettingsDl,
  SettingsDlItem,
  SettingsNote,
  SettingsSecret,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { KEY_ACCESS_OPTIONS } from "@/components/settings/api-key-access-options";
import {
  CliApiKeyDialog,
  type CreatedKey,
} from "@/components/settings/cli-api-key-dialog";
import {
  CliApiKeyRow,
  type CliApiKey,
} from "@/components/settings/cli-api-key-row";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { ApiKeyAccess } from "@/lib/mogplex-api/key-access";

type KeysResponse = {
  keys: CliApiKey[];
};

export function CliApiKeysSection() {
  const { confirmAction } = useActionDialog();
  const { data, mutate } = useSWR<KeysResponse>(
    "/api/settings/api-keys",
    (url: string) =>
      fetchJsonObject<KeysResponse>(url, "Failed to load Mogplex keys"),
  );
  const keys = data?.keys ?? [];

  const [showCreate, setShowCreate] = useState(false);
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [revoking, setRevoking] = useState<string | null>(null);
  const [changingAccess, setChangingAccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleCopyToken = async () => {
    if (!created?.token) return;
    const copiedToClipboard = await copyText(created.token);
    setCopyState(copiedToClipboard ? "copied" : "failed");
    if (copiedToClipboard) setTimeout(() => setCopyState("idle"), 2000);
  };

  const handleRevoke = async (keyId: string) => {
    const key = keys.find((item) => item.id === keyId);
    if (
      !(await confirmAction({
        title: `Revoke ${key?.name ?? "this key"}?`,
        description:
          "Clients and scripts using it stop authenticating right away. This cannot be undone.",
        actionLabel: "Revoke key",
      }))
    )
      return;
    setRevoking(keyId);
    setActionError(null);
    try {
      const res = await fetch(`/api/settings/api-keys/${keyId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        setActionError(result.error || "Unable to revoke this key");
      }
      await mutate();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to revoke this key",
      );
    } finally {
      setRevoking(null);
    }
  };

  const handleChangeAccess = async (keyId: string, next: ApiKeyAccess) => {
    setChangingAccess(keyId);
    setActionError(null);
    try {
      await fetchJsonObject(
        `/api/settings/api-keys/${keyId}`,
        "Unable to change this key's access",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access: next }),
        },
      );
      await mutate();
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to change this key's access",
      );
    } finally {
      setChangingAccess(null);
    }
  };

  // The phone chrome's action: the board's shorter "New key". The state
  // setter is stable, so this is one element per mount.
  const newKeyPhoneAction = useMemo(
    () => (
      <Button type="button" size="sm" onClick={() => setShowCreate(true)}>
        <Plus aria-hidden="true" />
        New key
      </Button>
    ),
    []
  );

  return (
    <>
      <PageHead
        title="Mogplex Keys"
        description="Personal access tokens (mog_...) for MCP clients, mogplex-cli, and scripts."
        phoneAction={newKeyPhoneAction}
        actions={
          <Button type="button" size="sm" onClick={() => setShowCreate(true)}>
            <Plus aria-hidden="true" />
            Generate new key
          </Button>
        }
      />
      <SettingsSection title="Keys" count={keys.length > 0 ? keys.length : undefined}>
        {actionError ? (
          <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />}>
            {actionError}
          </SettingsNote>
        ) : null}
        <SettingsCard data-testid="mogplex-keys">
          {created ? (
            <div className="app-set-reveal" role="status" data-testid="mogplex-key-reveal">
              <div className="app-set-reveal-head">
                <span className="app-set-row-lead">
                  <SettingsStatus tone="ok" />
                </span>
                <span className="app-set-row-main">
                  <span className="app-set-row-label">Key created: {created.name}</span>
                  <span className="app-set-row-desc">
                    Copy this key now. You will not be able to see it again.
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCreated(null);
                    setCopyState("idle");
                  }}
                >
                  Done
                </Button>
              </div>
              <div className="app-set-reveal-secret">
                <SettingsSecret value={created.token} />
                <Button type="button" variant="secondary" size="sm" onClick={handleCopyToken}>
                  {copyState === "copied" ? (
                    "Copied!"
                  ) : (
                    <>
                      <Copy aria-hidden="true" />
                      Copy<span className="sr-only"> to clipboard</span>
                    </>
                  )}
                </Button>
              </div>
              {copyState === "failed" ? (
                <p role="alert" className="app-set-row-desc m-0 text-[var(--bad)]">
                  Your browser blocked clipboard access. Select the key above
                  and copy it manually.
                </p>
              ) : null}
            </div>
          ) : null}
          {keys.length === 0 && !created ? (
            <EmptyState
              icon={<Key aria-hidden="true" />}
              title="No keys yet"
              text="Generate one to authenticate MCP clients and CLI tools."
            />
          ) : (
            keys.map((key) => (
              <CliApiKeyRow
                key={key.id}
                apiKey={key}
                changingAccess={changingAccess === key.id}
                revoking={revoking === key.id}
                onChangeAccess={handleChangeAccess}
                onRevoke={handleRevoke}
              />
            ))
          )}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title="Access"
        description="Each key has one of two access levels. Change it here at any time; a team owner can also limit every member's keys on the team's repositories."
      >
        <SettingsCard>
          <SettingsDl>
            {KEY_ACCESS_OPTIONS.map((option) => (
              <SettingsDlItem
                key={option.value}
                term={option.value === "full" ? "Full access" : "Automations only"}
              >
                {option.description}
              </SettingsDlItem>
            ))}
          </SettingsDl>
        </SettingsCard>
      </SettingsSection>

      <CliApiKeyDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        onCreated={async (key) => {
          setShowCreate(false);
          setCopyState("idle");
          setCreated(key);
          await mutate();
        }}
      />
    </>
  );
}
