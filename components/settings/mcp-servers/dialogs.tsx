"use client";

import { useId } from "react";
import { Field, Segmented, type SegmentedOption } from "@/components/kit/controls";
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { diagnosticMessages, type McpDiagnosticResult } from "@/lib/mcp-servers/diagnostic-result";
import { isSchemaDriftError } from "@/lib/schema-drift";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { McpServer, FormState } from "./types";
import { KeyValueEditor } from "./key-value-editor";
import { PermissionsEditor } from "./permissions-editor";
import { useMcpConnectionTest } from "./use-connection-test";

const TRANSPORT_OPTIONS: SegmentedOption<FormState["transport"]>[] = [
  { value: "http", label: "Streamable HTTP" },
  { value: "stdio", label: "Local (CLI only)" },
];

interface McpServerDialogProps {
  open: boolean;
  editingServer: McpServer | null;
  form: FormState;
  /** The form was edited since it opened; a test would not cover the edits. */
  dirty: boolean;
  formError: string | null;
  saving: boolean;
  onFormChange: (updater: (current: FormState) => FormState) => void;
  onClose: (open: boolean) => void;
  onSave: () => void;
  onTestResult: (result: McpDiagnosticResult) => void;
  toolNames?: string[];
}

/**
 * Add / edit dialog, 720px from 1024px up and full-screen below: name and
 * the enabled switch, the transport as a two-segment control, the URL or
 * command with its headers or environment, the tool permissions for HTTP
 * servers, and the extra JSON. The foot holds Test connection for a saved
 * HTTP server, Cancel (desktop only; the back arrow covers it on a phone)
 * and Save.
 */
export function McpServerDialog(props: McpServerDialogProps) {
  const editing = Boolean(props.editingServer);
  return (
    <Dialog open={props.open} onOpenChange={props.onClose}>
      <DialogContent
        className="lg:max-w-[720px]"
        // Radix selects the first field's text on open; an edit opens on the
        // dialog itself, so nothing is selected and a phone keeps its keyboard
        // down until a field is chosen.
        onOpenAutoFocus={(event) => {
          if (!editing) return;
          event.preventDefault();
          if (event.target instanceof HTMLElement) event.target.focus();
        }}
      >
        <McpServerDialogBody {...props} />
      </DialogContent>
    </Dialog>
  );
}

function McpServerDialogBody({
  editingServer,
  form,
  dirty,
  formError,
  saving,
  onFormChange,
  onClose,
  onSave,
  onTestResult,
  toolNames,
}: McpServerDialogProps) {
  const statusId = useId();
  const test = useMcpConnectionTest(editingServer, onTestResult);
  const dialogTitle = editingServer ? "Edit MCP server" : "Add MCP server";
  const dialogDescription = editingServer
    ? "Update the synced server definition. Saved secrets stay masked until you overwrite or clear them."
    : "Add a server for web chat and the CLI.";
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    onFormChange((current) => ({ ...current, [key]: value }));
  // Only a saved HTTP server can be tested from the browser; local servers
  // run through the CLI.
  const canTest =
    editingServer?.transport === "http" && form.transport === "http";
  const testStatus = testStatusLine(test, dirty);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{dialogTitle}</DialogTitle>
        <DialogDescription>{dialogDescription}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-4">
        {formError && (
          // The global deployment notice alerts the schema-drift message and
          // remounts on every failure; a live region here would read it twice.
          <p
            role={isSchemaDriftError(formError) ? undefined : "alert"}
            className="app-meta m-0 text-[var(--bad)]"
          >
            {formError}
          </p>
        )}

        <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-4">
          <Field label="Name">
            <Input
              id="mcp-server-name"
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              placeholder="My MCP server"
            />
          </Field>
          <div className="flex items-start gap-2.5 rounded-lg px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--line)] lg:mt-[22px]">
            <Switch
              aria-label="Server enabled"
              className="mt-0.5"
              checked={form.enabled}
              onCheckedChange={(checked) => set("enabled", checked)}
            />
            <span>
              <span className="block text-sm font-medium text-[var(--text-1)]">Enabled</span>
              <span className="app-meta block">Disabled servers stay saved but cannot provide tools.</span>
            </span>
          </div>
        </div>

        <div className="app-field">
          <span className="app-field-label" aria-hidden="true">Transport</span>
          <Segmented
            label="Transport"
            className="lg:self-start max-lg:w-full max-lg:[&>button]:flex-1 max-lg:[&>button]:justify-center"
            options={TRANSPORT_OPTIONS}
            value={form.transport}
            onChange={(transport) => set("transport", transport)}
          />
          <p className="app-field-help">
            {form.transport === "http"
              ? "Available in web chat and the CLI. Web chat requires a public server URL."
              : "Runs on your computer through the CLI. Not available in web chat."}
          </p>
        </div>

        {form.transport === "stdio" ? (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <Field label="Command">
                <Input
                  id="mcp-server-command"
                  value={form.command}
                  onChange={(event) => set("command", event.target.value)}
                  placeholder="npx"
                />
              </Field>
              <Field label="Args">
                <Textarea
                  id="mcp-server-args"
                  value={form.argsText}
                  onChange={(event) => set("argsText", event.target.value)}
                  className="min-h-20 font-mono text-xs"
                  placeholder="-y&#10;@supabase/mcp-server-supabase@latest"
                />
              </Field>
            </div>

            <KeyValueEditor
              entries={form.envEntries}
              onChange={(envEntries) => set("envEntries", envEntries)}
              label="Environment"
              description="Use secret environment values for tokens and access keys. Saved secrets stay masked until you overwrite or clear them."
            />
          </>
        ) : (
          <>
            <Field label="URL">
              <Input
                id="mcp-server-url"
                value={form.url}
                onChange={(event) => set("url", event.target.value)}
                placeholder="https://mcp.linear.app/mcp"
                className="font-mono"
              />
            </Field>

            <KeyValueEditor
              entries={form.headerEntries}
              onChange={(headerEntries) => set("headerEntries", headerEntries)}
              label="Header"
              description="Store authorization headers as secrets. Plain headers are useful for transport metadata or custom protocol flags."
            />

            <PermissionsEditor
              extraText={form.extraText}
              toolNames={toolNames}
              onChange={(extraText) => set("extraText", extraText)}
            />
          </>
        )}

        <Field
          label="Extra JSON"
          help="Additional config fields are passed through untouched in the CLI response as long as they do not override the core transport keys."
        >
          <Textarea
            id="mcp-server-extra"
            value={form.extraText}
            onChange={(event) => set("extraText", event.target.value)}
            className="min-h-28 font-mono text-xs"
            placeholder={`{\n  "cwd": "/repo",\n  "startup_timeout_ms": 15000\n}`}
          />
        </Field>
      </div>

      <DialogFooter className="lg:flex-wrap">
        {canTest ? (
          <>
            <p
              id={statusId}
              role="status"
              data-testid="mcp-dialog-test-status"
              className={
                testStatus
                  ? "m-0 flex basis-full items-start gap-2 text-xs leading-[18px] text-[var(--text-3)]"
                  : "sr-only"
              }
            >
              {testStatus ? (
                <>
                  <StatusIcon state={testStatus.state} className="mt-0.5 size-3.5 shrink-0" />
                  <span>{testStatus.text}</span>
                </>
              ) : null}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="lg:mr-auto"
              aria-describedby={statusId}
              disabled={saving || test.testing || dirty}
              onClick={() => void test.run()}
            >
              {test.testing ? "Testing connection..." : "Test connection"}
            </Button>
          </>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          className="max-lg:hidden"
          onClick={() => onClose(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button type="button" onClick={onSave} disabled={saving}>
          {saving ? "Saving..." : editingServer ? "Save changes" : "Create server"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** The foot's one-line test summary, or null when there is nothing to say. */
function testStatusLine(
  test: Pick<ReturnType<typeof useMcpConnectionTest>, "testing" | "result" | "error">,
  dirty: boolean
): { state: StatusIconState; text: string } | null {
  if (test.testing) return { state: "run", text: "Testing the saved settings. Lists tools without running them." };
  // An earlier result no longer describes the form once it has been edited.
  if (dirty) return { state: "queued", text: "Save your changes to test them." };
  if (test.error) return { state: "fail", text: test.error };
  if (test.result?.status === "error") return { state: "fail", text: diagnosticMessages[test.result.code] };
  if (test.result?.status === "success") {
    const count = test.result.tools.length;
    return {
      state: "done",
      text: `Connection test passed. ${count} ${count === 1 ? "tool" : "tools"} found${count > 0 ? ", listed under Tool permissions" : ""}.`,
    };
  }
  return null;
}

interface DeleteServerDialogProps {
  server: McpServer | null;
  deleting: boolean;
  onClose: () => void;
  onDelete: () => void;
}

export function DeleteServerDialog({
  server,
  deleting,
  onClose,
  onDelete,
}: DeleteServerDialogProps) {
  return (
    <AlertDialog
      open={Boolean(server)}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this MCP server?</AlertDialogTitle>
          <AlertDialogDescription>
            {server
              ? `This removes ${server.name} and deletes every Vault secret linked to it.`
              : "This removes the server definition and its linked Vault secrets."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onDelete} disabled={deleting}>
            {deleting ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
