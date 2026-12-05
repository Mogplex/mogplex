"use client";

import { Chip } from "@/components/kit/controls";
import { SettingsRow } from "@/components/kit/settings";
import { KEY_ACCESS_LABELS } from "@/components/settings/api-key-access-options";
import { Button } from "@/components/ui/button";
import type { ApiKeyAccess } from "@/lib/mogplex-api/key-access";

export type CliApiKey = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  access: ApiKeyAccess;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
};

type CliApiKeyRowProps = {
  apiKey: CliApiKey;
  changingAccess: boolean;
  revoking: boolean;
  onChangeAccess: (keyId: string, next: ApiKeyAccess) => void;
  onRevoke: (keyId: string) => void;
};

const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatKeyDate(value: string) {
  return dateFormat.format(new Date(value));
}

function formatLastUsed(value: string | null) {
  if (!value) return "Never used";
  const diffDays = Math.floor(
    (Date.now() - new Date(value).getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0) return "Last used today";
  if (diffDays === 1) return "Last used yesterday";
  if (diffDays < 30) return `Last used ${diffDays} days ago`;
  return `Last used ${formatKeyDate(value)}`;
}

/** One key: its name, access, dates, and the owner's actions on it. */
export function CliApiKeyRow({
  apiKey,
  changingAccess,
  revoking,
  onChangeAccess,
  onRevoke,
}: CliApiKeyRowProps) {
  const isFull = apiKey.access === "full";
  const facts = [
    apiKey.scopes.length > 0 ? apiKey.scopes.join(", ") : null,
    `Created ${formatKeyDate(apiKey.createdAt)}`,
    formatLastUsed(apiKey.lastUsedAt),
    apiKey.expiresAt ? `Expires ${formatKeyDate(apiKey.expiresAt)}` : null,
  ].filter(Boolean);
  return (
    <SettingsRow
      stack
      data-key-id={apiKey.id}
      label={
        <>
          {apiKey.name}
          <Chip>{KEY_ACCESS_LABELS[apiKey.access]}</Chip>
        </>
      }
      description={
        <>
          <span className="font-mono">{apiKey.prefix}</span> · {facts.join(" · ")}
        </>
      }
      end={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={changingAccess}
            onClick={() =>
              onChangeAccess(apiKey.id, isFull ? "automations" : "full")
            }
          >
            {changingAccess
              ? "..."
              : isFull
                ? "Limit to automations"
                : "Allow full access"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={revoking}
            onClick={() => onRevoke(apiKey.id)}
          >
            {revoking ? "..." : "Revoke"}
          </Button>
        </>
      }
    />
  );
}
