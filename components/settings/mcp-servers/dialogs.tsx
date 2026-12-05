"use client";

import { Field } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]";

interface McpServerDialogProps {
  open: boolean;
  editingServer: McpServer | null;
  form: FormState;
  formError: string | null;
  saving: boolean;
  onFormChange: (updater: (current: FormState) => FormState) => void;
  onClose: (open: boolean) => void;
  onSave: () => void;
  toolNames?: string[];
}

/**
 * Add / edit dialog: name and the enabled switch, the transport as 28px
 * tabs, the URL or command with its headers or environment, the tool
 * permissions for HTTP servers, and the extra JSON.
 */
export function McpServerDialog({
  open,
  editingServer,
  form,
  formError,
  saving,
  onFormChange,
  onClose,
  onSave,
  toolNames,
}: McpServerDialogProps) {
  const dialogTitle = editingServer ? "Edit MCP server" : "Add MCP server";
  const dialogDescription = editingServer
    ? "Update the synced server definition. Saved secrets stay masked until you overwrite or clear them."
    : "Add a server for web chat and the CLI.";
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    onFormChange((current) => ({ ...current, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {formError && (
            // The global deployment notice already alerts the schema-drift
            // message; here it is a polite status so a repeat failure is still
            // announced without reading the alert twice.
            <p
              role={isSchemaDriftError(formError) ? "status" : "alert"}
              className="app-meta m-0 text-[var(--bad)]"
            >
              {formError}
            </p>
          )}

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Field label="Name">
              <Input
                id="mcp-server-name"
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
                placeholder="My MCP server"
              />
            </Field>
            <div className="flex items-start gap-3 rounded-lg p-3 shadow-[inset_0_0_0_1px_var(--line)] lg:mt-[22px]">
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

          <Tabs
            value={form.transport}
            onValueChange={(value) => set("transport", value === "http" ? "http" : "stdio")}
            className="gap-3"
          >
            <div className="app-field">
              <span className="app-field-label">Transport</span>
              <TabsList className="app-subnav h-auto w-auto pb-0">
                <TabsTrigger value="http" className={TAB_CLASS}>Streamable HTTP</TabsTrigger>
                <TabsTrigger value="stdio" className={TAB_CLASS}>Local (CLI only)</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="stdio" className="space-y-4">
              <p className="app-meta m-0">
                Runs on your computer through the CLI. Not available in web chat.
              </p>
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
            </TabsContent>

            <TabsContent value="http" className="space-y-4">
              <p className="app-meta m-0">
                Available in web chat and the CLI. Web chat requires a public server URL.
              </p>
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
            </TabsContent>
          </Tabs>

          {form.transport === "http" && <PermissionsEditor
            extraText={form.extraText}
            toolNames={toolNames}
            onChange={(extraText) => set("extraText", extraText)}
          />}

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

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onClose(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={onSave} disabled={saving}>
            {saving ? "Saving..." : editingServer ? "Save changes" : "Create server"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
