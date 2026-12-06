"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Plus, Server } from "iconoir-react";
import { Chip, ChipRow } from "@/components/kit/controls";
import { EmptyState } from "@/components/kit/empty-state";
import { Panel } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { useShellChromeOverride } from "@/hooks/use-shell-chrome";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { McpDiagnosticResult } from "@/lib/mcp-servers/diagnostic-result";

import type { McpServer, McpServersResponse, FormState } from "./mcp-servers/types";
import { EMPTY_FORM } from "./mcp-servers/types";
import { serverToForm, buildPayload } from "./mcp-servers/helpers";
import { ServerCard } from "./mcp-servers/server-card";
import { McpServerDialog, DeleteServerDialog } from "./mcp-servers/dialogs";

async function readError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error || fallback;
}

/**
 * MCP Servers tab: the intro with transport counts and Add server, one card
 * per saved server, and the add / edit and delete dialogs.
 */
export function McpServersPageClient() {
  const { data, error, mutate } = useSWR<McpServersResponse>(
    "/api/mcp-servers",
    (url: string) =>
      fetchJsonObject<McpServersResponse>(url, "Failed to load MCP servers")
  );
  // Memoized so the identity is stable across renders - a fresh `[]` fallback
  // would invalidate every downstream useMemo on each render.
  const servers = useMemo(() => data?.servers ?? [], [data]);
  const loading = !data && !error;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<McpServer | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formDirty, setFormDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<McpServer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, McpDiagnosticResult>>({});

  const stats = useMemo(
    () => ({
      enabled: servers.filter((server) => server.enabled).length,
      stdio: servers.filter((server) => server.transport === "stdio").length,
      http: servers.filter((server) => server.transport === "http").length,
    }),
    [servers]
  );

  const openCreateDialog = () => {
    setEditingServer(null);
    setForm(EMPTY_FORM);
    setFormDirty(false);
    setFormError(null);
    setDialogOpen(true);
  };

  // Below 1024px "Add server" moves into the phone chrome (the board's
  // `[[chrome:Connections|Add server]]`); the in-page button is desktop only.
  const openCreateRef = useRef(openCreateDialog);
  useEffect(() => {
    openCreateRef.current = openCreateDialog;
  });
  const phoneAddServer = useMemo(
    () => (
      <Button type="button" size="sm" onClick={() => openCreateRef.current()}>
        <Plus aria-hidden="true" />
        Add server
      </Button>
    ),
    []
  );
  useShellChromeOverride(null, phoneAddServer);

  const openEditDialog = (server: McpServer) => {
    setEditingServer(server);
    setForm(serverToForm(server));
    setFormDirty(false);
    setFormError(null);
    setDialogOpen(true);
  };

  const closeDialog = (open: boolean) => {
    setDialogOpen(open);
    if (!open && !saving) {
      setEditingServer(null);
      setForm(EMPTY_FORM);
      setFormError(null);
    }
  };

  const changeForm = (updater: (current: FormState) => FormState) => {
    setForm(updater);
    setFormDirty(true);
  };

  const recordTestResult = (serverId: string, result: McpDiagnosticResult) =>
    setTestResults((current) => ({ ...current, [serverId]: result }));

  const handleSave = async () => {
    setSaving(true);
    setFormError(null);
    setPageError(null);

    try {
      const payload = buildPayload(form);
      const response = await fetch(
        editingServer ? `/api/mcp-servers/${editingServer.id}` : "/api/mcp-servers",
        {
          method: editingServer ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!response.ok) {
        throw new Error(await readError(response, "Failed to save MCP server"));
      }

      await mutate();
      setDialogOpen(false);
      setEditingServer(null);
      setForm(EMPTY_FORM);
    } catch (error) {
      setFormError((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (server: McpServer, enabled: boolean) => {
    setPageError(null);
    try {
      const response = await fetch(`/api/mcp-servers/${server.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Failed to update MCP server"));
      }
      await mutate();
    } catch (error) {
      setPageError((error as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    setPageError(null);
    try {
      const response = await fetch(`/api/mcp-servers/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Failed to delete MCP server"));
      }

      await mutate();
      setDeleteTarget(null);
    } catch (error) {
      setPageError((error as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mt-2 xl:mt-4" data-testid="mcp-servers">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-sm font-medium text-[var(--text-1)]">Server definitions</h2>
          <p className="m-0 mt-0.5 max-w-[640px] text-xs text-[var(--text-3)]">
            Enabled public HTTP servers provide tools in web chat and the CLI.
            Local servers run through the CLI. Saved secrets stay hidden in the browser.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* py-0 only: below 1024 the row bleeds to the screen edge and its own
              16px inline padding keeps the chips on the page gutter. */}
          <ChipRow className="flex-nowrap py-0">
            <Chip>{stats.enabled} enabled</Chip>
            <Chip>{stats.stdio} stdio</Chip>
            <Chip>{stats.http} http</Chip>
          </ChipRow>
          <Button size="sm" onClick={openCreateDialog} className="ml-auto max-lg:hidden">
            <Plus aria-hidden="true" />
            Add server
          </Button>
        </div>
      </div>

      {pageError && (
        <p role="alert" className="app-meta m-0 mt-3 text-[var(--bad)]">{pageError}</p>
      )}
      {error && !pageError && (
        <p role="alert" className="app-meta m-0 mt-3 text-[var(--bad)]">Unable to load MCP servers.</p>
      )}

      {loading ? (
        <p role="status" className="app-meta m-0 mt-4">Loading MCP servers…</p>
      ) : servers.length === 0 ? (
        <Panel flush className="mt-4">
          <EmptyState
            icon={<Server aria-hidden="true" />}
            title="No synced MCP servers yet."
            text="Servers you add here provide their tools to web chat, Control and the CLI."
          />
        </Panel>
      ) : (
        <div className="mt-4 grid gap-3">
          {servers.map((server) => (
            <ServerCard
              key={`${server.id}:${server.updatedAt}`}
              server={server}
              onEdit={openEditDialog}
              onDelete={setDeleteTarget}
              onToggle={(enabled) => handleToggle(server, enabled)}
              onTestResult={(result) => recordTestResult(server.id, result)}
            />
          ))}
        </div>
      )}

      <McpServerDialog
        open={dialogOpen}
        editingServer={editingServer}
        form={form}
        dirty={formDirty}
        formError={formError}
        saving={saving}
        onFormChange={changeForm}
        onTestResult={(result) => {
          if (editingServer) recordTestResult(editingServer.id, result);
        }}
        onClose={closeDialog}
        onSave={() => void handleSave()}
        toolNames={(() => {
          const result = editingServer ? testResults[editingServer.id] : undefined;
          return result?.status === "success" && result.serverUpdatedAt === editingServer?.updatedAt ? result.tools.map((tool) => tool.name) : [];
        })()}
      />

      <DeleteServerDialog
        server={deleteTarget}
        deleting={deleting}
        onClose={() => setDeleteTarget(null)}
        onDelete={() => void handleDelete()}
      />
    </div>
  );
}
