"use client";

import { useState } from "react";
import { Field, SelectField } from "@/components/kit/controls";
import { SettingsNote } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import {
  ApiKeyAccessOptions,
  KEY_ACCESS_OPTIONS,
} from "@/components/settings/api-key-access-options";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ApiKeyAccess } from "@/lib/mogplex-api/key-access";

export type CreatedKey = {
  id: string;
  name: string;
  token: string;
  prefix: string;
  expiresAt: string | null;
};

/** Name, expiration and access for a new key; hands the one-time token back. */
export function CliApiKeyDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (key: CreatedKey) => void;
}) {
  const [keyName, setKeyName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<number | null>(null);
  const [access, setAccess] = useState<ApiKeyAccess>("full");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  function reset() {
    setKeyName("");
    setExpiresInDays(null);
    setAccess("full");
    setCreateError(null);
  }

  async function handleCreate() {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/settings/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: keyName,
          expiresInDays: expiresInDays ?? undefined,
          access,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        setCreateError(result.error || "Failed to create key");
        return;
      }
      onCreated({ ...result, name: keyName });
      reset();
    } catch {
      setCreateError("Network error");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Generate Mogplex key</DialogTitle>
          <DialogDescription>
            A personal access token for MCP clients, the CLI, and scripts.
          </DialogDescription>
        </DialogHeader>
        {createError && (
          <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />}>
            {createError}
          </SettingsNote>
        )}
        <div className="flex flex-col gap-4">
          <Field label="Key name">
            <input
              type="text"
              className="app-input h-8 w-full"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g., laptop CLI, work machine"
              maxLength={100}
              autoFocus
            />
          </Field>
          <Field label="Expiration" help="Optional. Expired keys stop working but stay listed until revoked.">
            <SelectField
              className="w-full [&>select]:h-8 [&>select]:w-full"
              value={expiresInDays ?? ""}
              onChange={(e) =>
                setExpiresInDays(e.target.value ? Number(e.target.value) : null)
              }
            >
              <option value="">Never expires</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="365">1 year</option>
            </SelectField>
          </Field>
          <div className="app-field">
            <span className="app-field-label">Access</span>
            <ApiKeyAccessOptions
              idPrefix="new-key-access"
              label="Access"
              options={KEY_ACCESS_OPTIONS}
              value={access}
              onChange={setAccess}
            />
          </div>
        </div>
        <DialogFooter className="border-t border-border pt-4">
          <DialogClose asChild>
            <Button type="button" variant="secondary" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            size="sm"
            disabled={creating || !keyName.trim()}
            onClick={() => void handleCreate()}
          >
            {creating ? "Creating..." : "Generate key"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
