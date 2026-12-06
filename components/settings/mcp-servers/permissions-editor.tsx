"use client";

import { useState } from "react";
import { Field, SectionLabel } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { readToolPolicy, toolApproval, updateToolPolicy, normalizeToolNames, type ToolApproval } from "@/lib/mcp-servers/policy";
import { parseExtra } from "./helpers";

const effectiveLabel = (effective: string) =>
  effective === "deny" ? "Blocked" : effective === "prompt" ? "Control only: approval required" : "Workspace chat and Control";

/**
 * Tool permissions for an HTTP server: the default approval, whether new
 * tools are allowed, the allow and block lists, and a 44px row per known
 * tool with its own approval.
 */
export function PermissionsEditor({ extraText, onChange, toolNames = [] }: {
  extraText: string;
  onChange: (value: string) => void;
  toolNames?: string[];
}) {
  const [newTool, setNewTool] = useState("");
  let extra: Record<string, unknown>;
  let policy: ReturnType<typeof readToolPolicy>;
  try {
    extra = parseExtra(extraText);
    policy = readToolPolicy(extra);
  } catch {
    return <p role="alert" className="m-0 border-t border-[var(--line)] pt-4 text-sm text-[var(--bad)]">Tool permissions are invalid. Correct the permission fields in Extra JSON before saving.</p>;
  }
  const write = (value: Record<string, unknown>) => onChange(JSON.stringify(value, null, 2));
  // Rows show the lists as they will be saved; the textareas keep raw text.
  const shown = {
    ...policy,
    ...(policy.enabled_tools ? { enabled_tools: normalizeToolNames(policy.enabled_tools) } : {}),
    ...(policy.disabled_tools ? { disabled_tools: normalizeToolNames(policy.disabled_tools) } : {}),
  };
  const names = [...new Set([...toolNames, ...Object.keys(policy.tools ?? {}), ...(shown.enabled_tools ?? []), ...(shown.disabled_tools ?? [])])].filter(Boolean).sort();
  const setMode = (mode: ToolApproval | "inherit", tool?: string) => write(updateToolPolicy(extra, { mode, tool }));
  const lines = (value: string) => value ? value.split("\n") : [];

  return <section aria-label="Tool permissions" className="space-y-4 border-t border-[var(--line)] pt-2">
    <SectionLabel meta="Changes apply on the next turn">
      <h3 className="m-0 text-sm font-medium text-[var(--text-1)]">Tool permissions</h3>
    </SectionLabel>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Field label="Default approval" htmlFor="mcp-default-approval" help="Tools that need approval are available in Control only, not workspace chat. The CLI also receives these permissions.">
        <>
          <Select value={policy.default_tools_approval_mode === "approve" ? "auto" : policy.default_tools_approval_mode ?? "auto"} onValueChange={(value) => setMode(value as ToolApproval)}>
            <SelectTrigger id="mcp-default-approval" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Run automatically</SelectItem>
              <SelectItem value="prompt">Ask in Control</SelectItem>
            </SelectContent>
          </Select>
        </>
      </Field>
      <div className="flex items-start gap-3 rounded-lg p-3 shadow-[inset_0_0_0_1px_var(--line)] lg:mt-[22px]">
        <Switch id="mcp-all-tools" className="mt-0.5" checked={policy.enabled_tools === undefined} onCheckedChange={(checked) => {
          const next = { ...extra };
          if (checked) delete next.enabled_tools;
          else next.enabled_tools = [];
          write(next);
        }} />
        <span>
          <label htmlFor="mcp-all-tools" className="block text-sm font-medium text-[var(--text-1)]">Allow all tools unless blocked</label>
          <span className="app-meta block">New tools are available as soon as the server lists them.</span>
        </span>
      </div>
    </div>
    {policy.enabled_tools !== undefined && <Field label="Allowed tools (one name per line)" help="An empty list allows no tools. New tools stay unavailable until added here.">
      <Textarea id="mcp-allowed-tools" className="font-mono text-xs" value={policy.enabled_tools.join("\n")} onChange={(event) => write({ ...extra, enabled_tools: lines(event.target.value) })} />
    </Field>}
    <Field label="Blocked tools (one name per line)" help="Blocked tools remain unavailable even if their approval allows them.">
      <Textarea id="mcp-blocked-tools" className="font-mono text-xs" value={(policy.disabled_tools ?? []).join("\n")} onChange={(event) => write({ ...extra, disabled_tools: lines(event.target.value) })} />
    </Field>
    <div>
      <SectionLabel>
        <h4 className="m-0 text-xs font-medium text-[var(--text-2)]">Per-tool approval</h4>
      </SectionLabel>
      <ul className="-mx-2 m-0 list-none p-0">
        {names.map((name) => {
          const entry = policy.tools?.[name];
          const mode = entry?.approval_mode === "approve" ? "auto" : entry?.approval_mode ?? "inherit";
          const effective = toolApproval(shown, name);
          return <li key={name} className="app-list-row app-list-row--tall gap-4 px-2 hover:bg-transparent max-lg:h-auto max-lg:flex-wrap max-lg:py-2">
            <span className="app-list-row-main">
              <span className="break-all font-mono text-xs text-[var(--text-1)]">{name}</span>
              <span className="app-list-row-sub">{effectiveLabel(effective)}</span>
              {entry?.enabled === false && <span className="mt-1 flex items-center gap-2 text-xs text-[var(--text-3)]">
                <Switch aria-label={`Enable ${name}`} checked={false} onCheckedChange={() => {
                  const tools = (extra.tools ?? {}) as Record<string, Record<string, unknown>>;
                  write({ ...extra, tools: { ...tools, [name]: { ...tools[name], enabled: true } } });
                }} />
                Disabled in saved settings
              </span>}
            </span>
            <Select disabled={entry?.enabled === false} value={mode} onValueChange={(value) => setMode(value as ToolApproval | "inherit", name)}>
              <SelectTrigger aria-label={`Approval for ${name}`} className="w-[168px] flex-none max-lg:w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Use default</SelectItem>
                <SelectItem value="auto">Run automatically</SelectItem>
                <SelectItem value="prompt">Ask in Control</SelectItem>
                <SelectItem value="deny">Block</SelectItem>
              </SelectContent>
            </Select>
          </li>;
        })}
      </ul>
      <div className="mt-2 flex flex-col gap-2 lg:flex-row">
        <Input aria-label="Tool name for approval override" placeholder="Exact tool name" className="font-mono" value={newTool} onChange={(event) => setNewTool(event.target.value)} />
        <Button type="button" variant="secondary" disabled={!newTool.trim() || names.includes(newTool.trim())} onClick={() => { setMode("inherit", newTool.trim()); setNewTool(""); }}>Add tool rule</Button>
      </div>
      <p className="app-meta m-0 mt-2">Test the saved connection to list its tools, or enter an exact tool name.</p>
    </div>
  </section>;
}
