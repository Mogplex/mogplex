"use client";

import { useState } from "react";
import { NavArrowDown, Plus, WarningTriangle, Xmark } from "iconoir-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_ENV_SYNC_MODE,
  resolveEffectiveEnvSyncMode,
  type EnvSyncMode,
} from "@/lib/repo-settings";
import {
  createEnvVarRow,
  envVarsFromRows,
  mergePastedEnv,
  rowsFromEnvVars,
  withRequestedNames,
  type EnvVarRow,
} from "@/lib/project-settings/env-var-rows";
import type { Repo } from "@/lib/types";
import { envDraftStatus, envRequestNotice } from "@/lib/project-settings/env-panel-text";
import "./env-vars-panel.css";

const SCOPE_OPTIONS: { value: EnvSyncMode; label: string }[] = [
  { value: "sandbox-only", label: "Sandbox only" },
  { value: "sandbox-and-preview", label: "Sandbox + preview conventions" },
];

/**
 * Key/value editor for a project's sandbox environment variables. Values are
 * masked until revealed; the scope applies to every variable in the project.
 */
export function EnvVarsPanel({
  repo,
  onSave,
  onCancel,
  requestedNames,
  requestedFor,
}: {
  repo: Repo;
  onSave: (repo: Repo) => Promise<void>;
  /** Leaves without saving; the footer's Cancel. */
  onCancel?: () => void;
  /** Names Control asked for; each missing one gets an empty row. */
  requestedNames?: readonly string[];
  /** The session that asked, named in the notice under the table. */
  requestedFor?: string;
}) {
  const seedRows = () =>
    withRequestedNames(rowsFromEnvVars(repo.sandbox_env_vars), requestedNames);
  const [rows, setRows] = useState(seedRows);
  const [scope, setScope] = useState<EnvSyncMode>(() =>
    resolveEffectiveEnvSyncMode(repo.env_sync_mode || DEFAULT_ENV_SYNC_MODE)
  );
  // Re-seed from the saved project when it changes underneath an untouched
  // draft, e.g. after a save the server normalized (quotes stripped).
  const savedKey = JSON.stringify([
    repo.sandbox_env_vars ?? null,
    repo.env_sync_mode ?? null,
  ]);
  const [seededKey, setSeededKey] = useState(savedKey);
  const [dirty, setDirty] = useState(false);
  if (savedKey !== seededKey && !dirty) {
    setSeededKey(savedKey);
    setRows(seedRows());
    setScope(
      resolveEffectiveEnvSyncMode(repo.env_sync_mode || DEFAULT_ENV_SYNC_MODE)
    );
  }
  // A new request from Control adds its names to the open draft rather than
  // replacing it, so unsaved edits survive.
  const requestedKey = requestedNames?.join(",") ?? "";
  const [seededRequest, setSeededRequest] = useState(requestedKey);
  if (requestedKey !== seededRequest) {
    setSeededRequest(requestedKey);
    setRows((current) => withRequestedNames(current, requestedNames));
  }
  // Requested names left empty on the last save; they were not stored.
  const [skipped, setSkipped] = useState<string[]>([]);
  const editRows: typeof setRows = (next) => {
    setDirty(true);
    setSkipped([]);
    setRows(next);
  };
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateRow = (id: string, patch: Partial<EnvVarRow>) =>
    editRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );

  const importPaste = () => {
    // Parse before touching state: a throw inside a setState updater would
    // escape this try and surface as a render error.
    let merged: EnvVarRow[];
    try {
      merged = mergePastedEnv(rows, pasteText);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read .env text");
      return;
    }
    editRows(merged);
    setPasteText("");
    setPasteOpen(false);
    setError(null);
  };

  const save = async () => {
    const result = envVarsFromRows(rows);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setSkipped([]);
    setSaving(true);
    try {
      await onSave({
        ...repo,
        env_sync_mode: scope,
        sandbox_env_vars: result.vars,
      });
      setDirty(false);
      setSkipped(
        rows
          .filter((row) => row.requested && !row.value && row.key.trim())
          .map((row) => row.key.trim())
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save environment variables"
      );
    } finally {
      setSaving(false);
    }
  };

  const status = envDraftStatus(rows);
  const notice = envRequestNotice(
    rows.filter((row) => row.requested && !row.value).map((row) => row.key.trim()).filter(Boolean),
    requestedFor
  );

  return (
    <div className="env-panel">
      <div className="env-panel-body">
        <label className="env-scope">
          <span className="env-scope-label">Scope</span>
          <span className="env-select">
            <select
              aria-label="Variable scope"
              value={scope}
              onChange={(event) => {
                setDirty(true);
                setScope(event.target.value as EnvSyncMode);
              }}
            >
              {SCOPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <NavArrowDown aria-hidden="true" strokeWidth={2} />
          </span>
          <span className="env-scope-help">
            Applies to every variable in this project when its sandbox starts.
          </span>
        </label>

        <div role="group" aria-label="Environment variables" className="env-table">
          {rows.length === 0 ? (
            <p className="env-empty">No variables yet. Add one or paste a .env file.</p>
          ) : (
            <div className="env-table-head" aria-hidden="true">
              <span>Name</span>
              <span>Value</span>
            </div>
          )}
          {rows.map((row, index) => (
            <div key={row.id} className="env-row">
              <Input
                aria-label={`Variable ${index + 1} name`}
                value={row.key}
                onChange={(event) => updateRow(row.id, { key: event.target.value })}
                placeholder="KEY"
                className="env-name"
              />
              <PasswordInput
                label={`${row.key.trim() || `variable ${index + 1}`} value`}
                value={row.value}
                onChange={(event) => updateRow(row.id, { value: event.target.value })}
                placeholder={row.requested ? "Needed by Control" : "value"}
                autoComplete="off"
                data-1p-ignore
                data-lpignore="true"
                containerClassName="env-value"
              />
              <button
                type="button"
                className="env-remove"
                aria-label={`Remove ${row.key.trim() || `variable ${index + 1}`}`}
                onClick={() => editRows((current) => current.filter((item) => item.id !== row.id))}
              >
                <Xmark aria-hidden="true" strokeWidth={1.8} />
              </button>
            </div>
          ))}
        </div>

        {notice ? (
          <p className="env-notice">
            <WarningTriangle aria-hidden="true" strokeWidth={1.8} />
            <span>
              {notice.lead}
              <strong>{notice.names}</strong>
              {notice.rest}
            </span>
          </p>
        ) : null}

        <div className="env-add">
          <Button
            type="button"
            variant="secondary"
            onClick={() => editRows((current) => [...current, createEnvVarRow()])}
          >
            <Plus aria-hidden className="size-4" />
            Add variable
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-expanded={pasteOpen}
            onClick={() => setPasteOpen((current) => !current)}
          >
            Paste .env
          </Button>
        </div>
        {pasteOpen ? (
          <div className="space-y-2">
            <Textarea
              aria-label="Paste .env contents"
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder={"API_URL=https://example.com\nTOKEN=..."}
              className="min-h-32 font-mono text-xs"
            />
            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={importPaste}>
                Import
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Cancel paste"
                onClick={() => setPasteOpen(false)}
              >
                Cancel
              </Button>
            </div>
            <p className="env-scope-help">
              Existing names take the pasted value; new names are added. Quotes
              around values are stripped.
            </p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="env-error">
            {error}
          </p>
        ) : null}

        {skipped.length > 0 ? (
          <p role="status" className="env-scope-help">
            Still empty, not saved: {skipped.join(", ")}. Control needs these to
            continue.
          </p>
        ) : null}
      </div>

      <div className="env-footer">
        <span className="env-footer-status">{status}</span>
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="button" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save variables"}
        </Button>
      </div>
    </div>
  );
}
