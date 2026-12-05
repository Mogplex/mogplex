"use client";

import { Key, Plus, Xmark } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import type { KeyValueEntry } from "./types";
import { createEntry } from "./helpers";

interface KeyValueEditorProps {
  entries: KeyValueEntry[];
  onChange: (entries: KeyValueEntry[]) => void;
  /** Singular noun: "Header" or "Environment". */
  label: string;
  description: string;
}

/**
 * Headers or environment variables as one row each: the name, the value (a
 * masked field for secrets, with a Saved chip when the server holds one),
 * the secret switch and a remove control. Plain and secret rows are added
 * from the buttons underneath.
 */
export function KeyValueEditor({
  entries,
  onChange,
  label,
  description,
}: KeyValueEditorProps) {
  const noun = label.toLowerCase();
  const updateEntry = (entryId: string, patch: Partial<KeyValueEntry>) => {
    onChange(
      entries.map((entry) =>
        entry.id === entryId ? { ...entry, ...patch } : entry
      )
    );
  };

  const removeEntry = (entryId: string) => {
    onChange(entries.filter((entry) => entry.id !== entryId));
  };

  const addEntry = (isSecret = false) => {
    onChange([...entries, createEntry({ isSecret })]);
  };

  return (
    <div className="space-y-2">
      <div className="app-field">
        <span className="app-field-label">{label}s</span>
        <p className="app-field-help">{description}</p>
      </div>

      {entries.length === 0 ? (
        <p className="app-meta m-0 rounded-lg px-3 py-3 shadow-[inset_0_0_0_1px_var(--line)]">
          No {noun}s configured yet.
        </p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, index) => {
            const showSavedBadge =
              entry.isSecret &&
              entry.saved &&
              !entry.clearRequested &&
              entry.value.trim().length === 0;

            return (
              <div
                key={entry.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto]"
              >
                <Input
                  value={entry.key}
                  onChange={(event) => updateEntry(entry.id, { key: event.target.value })}
                  placeholder={`${label} name`}
                  className="font-mono max-lg:col-span-2"
                />
                <PasswordInput
                  label={entry.key.trim() || `${noun} secret ${index + 1}`}
                  type={entry.isSecret ? "password" : "text"}
                  previewable={!showSavedBadge}
                  value={entry.value}
                  onChange={(event) =>
                    updateEntry(entry.id, {
                      value: event.target.value,
                      clearRequested: false,
                    })
                  }
                  placeholder={
                    entry.isSecret
                      ? showSavedBadge
                        ? "Overwrite saved secret"
                        : "Secret value"
                      : "Value"
                  }
                />
                <div className="flex items-center gap-1">
                  {showSavedBadge && <Chip>Saved</Chip>}
                  {entry.isSecret && entry.saved && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="px-2"
                      onClick={() =>
                        updateEntry(entry.id, {
                          clearRequested: !entry.clearRequested,
                          value: "",
                        })
                      }
                    >
                      {entry.clearRequested ? "Keep saved secret" : "Clear saved secret"}
                    </Button>
                  )}
                  <label className="app-meta flex items-center gap-1.5 px-1">
                    <Switch
                      checked={entry.isSecret}
                      onCheckedChange={(checked) =>
                        updateEntry(entry.id, {
                          isSecret: checked,
                          value: checked ? "" : entry.value,
                          clearRequested: false,
                        })
                      }
                    />
                    Secret
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${entry.key.trim() || noun}`}
                    onClick={() => removeEntry(entry.id)}
                  >
                    <Xmark aria-hidden="true" />
                  </Button>
                </div>
                {entry.clearRequested && (
                  <p className="app-meta col-span-full m-0 text-[var(--warn)]">
                    This saved secret will be deleted when you save.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        <Button type="button" size="sm" variant="ghost" onClick={() => addEntry(false)}>
          <Plus aria-hidden="true" />
          Add plain {noun}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => addEntry(true)}>
          <Key aria-hidden="true" />
          Add secret {noun}
        </Button>
      </div>
    </div>
  );
}
