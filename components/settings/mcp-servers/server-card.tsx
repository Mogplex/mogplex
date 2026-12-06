"use client";

import { useState } from "react";
import { Terminal } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { Panel } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { readToolPolicy } from "@/lib/mcp-servers/policy";
import type { McpDiagnosticResult } from "@/lib/mcp-servers/diagnostic-result";
import type { McpServer } from "./types";
import { ConnectionTest } from "./connection-test";

interface ServerCardProps {
  server: McpServer;
  onEdit: (server: McpServer) => void;
  onDelete: (server: McpServer) => void;
  onToggle: (enabled: boolean) => void | Promise<void>;
  onTestResult: (result: McpDiagnosticResult) => void;
}

function plural(count: number, noun: string) {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}

/** One line on what the saved tool policy does: the default, or how many tools ask. */
function approvalSummary(extra: Record<string, unknown>) {
  try {
    const policy = readToolPolicy(extra);
    if (policy.default_tools_approval_mode === "prompt") return "Ask in Control";
    const asking = Object.values(policy.tools ?? {}).filter((tool) => tool.approval_mode === "prompt").length;
    return asking > 0 ? `Ask in Control for ${plural(asking, "tool")}` : "Run automatically";
  } catch {
    return "Permissions invalid";
  }
}

function formatUpdated(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * A saved MCP server: name and transport chips with the enable switch (which
 * alone shows whether it is on), the URL or command, saved secrets, approval
 * and last update (the update hides on phones), then the connection test for
 * HTTP servers or the CLI note for stdio ones, and Edit / Delete.
 */
export function ServerCard({ server, onEdit, onDelete, onToggle, onTestResult }: ServerCardProps) {
  const [toggling, setToggling] = useState(false);
  const http = server.transport === "http";
  const secrets = http ? server.headerSecretNames.length : server.envSecretNames.length;
  const extraCount = http
    ? Object.keys(server.headerPlain).length + server.headerSecretNames.length
    : server.args.length;
  const actions = (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => onEdit(server)}>Edit</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => onDelete(server)}>Delete</Button>
    </>
  );

  return (
    <Panel flush data-testid={`mcp-server-${server.id}`}>
      <div className="flex h-11 items-center gap-2 pr-3 pl-4 max-lg:px-3">
        <span className="min-w-0 truncate text-sm font-medium text-[var(--text-1)]">{server.name}</span>
        <Chip>{http ? "HTTP" : "STDIO"}</Chip>
        {!http && <Chip>CLI only</Chip>}
        <Switch
          className="ml-auto"
          aria-label={`${server.name} enabled`}
          checked={server.enabled}
          disabled={toggling}
          onCheckedChange={(checked) => {
            setToggling(true);
            void Promise.resolve(onToggle(checked)).finally(() => setToggling(false));
          }}
        />
      </div>
      <p className="m-0 truncate px-4 font-mono text-xs text-[var(--text-3)] max-lg:px-3">
        {http ? (server.url ?? "No URL") : (server.command ?? "No command")}
        <span className="text-[var(--text-4)]"> · </span>
        {plural(extraCount, http ? "header" : "arg")}
      </p>
      <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 px-4 pt-1 pb-3 text-xs text-[var(--text-3)] max-lg:px-3 [&>span+span]:before:mr-3 [&>span+span]:before:text-[var(--text-4)] [&>span+span]:before:content-['·']">
        <span>{secrets === 0 ? "No secrets" : plural(secrets, "saved secret")}</span>
        {http && <span>{approvalSummary(server.extra)}</span>}
        <span className="max-lg:hidden">Updated {formatUpdated(server.updatedAt)}</span>
      </p>
      {http ? (
        <ConnectionTest server={server} onResult={onTestResult} actions={actions} />
      ) : (
        <>
          <p className="mx-4 my-0 flex items-start gap-2 border-t border-[var(--line)] py-3 text-sm text-[var(--text-3)] max-lg:mx-3">
            <Terminal aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            Local servers run through the CLI. Test this server from the CLI on your computer.
          </p>
          <div className="flex min-h-11 items-center justify-end gap-1 border-t border-[var(--line)] px-2 py-1.5">
            {actions}
          </div>
        </>
      )}
    </Panel>
  );
}
