"use client";

import { Key, Plus, Undo, Xmark } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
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
 * masked field for secrets, with a Saved chip when the server holds one) and
 * an X. The X removes a new row; on a saved secret it marks the secret for
 * deletion on save, and turns into Keep to undo that. Plain and secret rows
 * are added from the buttons underneath. Below 1024px the name takes its own
 * row above the value.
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

            const name = entry.key.trim() || `${noun} ${index + 1}`;
            const placeholder = entry.isSecret
              ? entry.clearRequested
                ? "Deleted when you save"
                : showSavedBadge
                  ? "Saved secret · enter a value to overwrite"
                  : "Secret value"
              : "Value";

            return (
              <div
                key={entry.id}
                data-testid="mcp-kv-row"
                className="grid grid-cols-[minmax(0,1fr)_auto_28px] items-center gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto_28px]"
              >
                <Input
                  value={entry.key}
                  onChange={(event) => updateEntry(entry.id, { key: event.target.value })}
                  placeholder={`${label} name`}
                  aria-label={`${label} name ${index + 1}`}
                  className="col-span-full font-mono lg:col-span-1 lg:h-7"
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
                  placeholder={placeholder}
                  className="font-mono lg:h-7"
                />
                <span className="flex min-w-0 justify-end empty:hidden">
                  {showSavedBadge ? <Chip>Saved</Chip> : null}
                </span>
                {entry.saved ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="col-start-3 lg:col-start-4"
                    aria-label={entry.clearRequested ? `Keep ${name}` : `Clear ${name}`}
                    title={entry.clearRequested ? "Keep the saved secret" : "Delete the saved secret when you save"}
                    onClick={() =>
                      updateEntry(entry.id, {
                        clearRequested: !entry.clearRequested,
                        value: "",
                      })
                    }
                  >
                    {entry.clearRequested ? <Undo aria-hidden="true" /> : <Xmark aria-hidden="true" />}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="col-start-3 lg:col-start-4"
                    aria-label={`Remove ${name}`}
                    onClick={() => removeEntry(entry.id)}
                  >
                    <Xmark aria-hidden="true" />
                  </Button>
                )}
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

      <div className="-ml-2.5 flex flex-wrap gap-1">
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
