"use client";

import type { ReactNode } from "react";
import { SectionLabel } from "@/components/kit/controls";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import { diagnosticMessages, type McpDiagnosticResult } from "@/lib/mcp-servers/diagnostic-result";
import type { McpServer } from "./types";
import { useMcpConnectionTest } from "./use-connection-test";

const approvalLabel = (approval: string) =>
  approval === "deny" ? "Blocked" : approval === "prompt" ? "Control only: approval required" : "Runs automatically";

/**
 * Lists an HTTP server's tools without running them. The result line and the
 * discovered tools sit above the card foot, which holds Test connection and
 * the card's `actions` (Edit / Delete).
 */
export function ConnectionTest({ server, onResult, actions }: {
  server: McpServer;
  onResult: (result: McpDiagnosticResult) => void;
  actions?: ReactNode;
}) {
  const { testing, result, error, run } = useMcpConnectionTest(server, onResult);
  if (server.transport === "stdio") return null;
  const success = result?.status === "success" ? result : null;
  const available = success?.tools.filter((tool) => tool.approval !== "deny") ?? [];
  const automatic = available.filter((tool) => tool.approval !== "prompt").length;
  const prompts = available.length - automatic;
  const failure = error ?? (result?.status === "error" ? diagnosticMessages[result.code] : null);
  return <>
    <div role="status" aria-live="polite" className="mx-4 border-t border-[var(--line)] py-3 text-sm max-lg:mx-3">
      {!result && !error && !testing && <p className="app-meta m-0">Not tested in this visit.</p>}
      {failure && <p className="m-0 flex items-start gap-2 text-[var(--text-2)]"><SettingsStatus tone="bad" className="mt-[3px]" />{failure}</p>}
      {success && <>
        <p className="m-0 flex items-start gap-2">
          <SettingsStatus tone="ok" className="mt-[3px]" />
          <span>
            <span className="font-medium text-[var(--text-1)]">Connection test passed. {success.tools.length} {success.tools.length === 1 ? "tool" : "tools"} found.</span>
            {" "}
            {success.enabled
              ? <span className="text-[var(--text-3)]">{automatic} available in workspace chat. Control approval required: {prompts}. Blocked: {success.tools.length - available.length}.</span>
              : <span className="text-[var(--text-3)]">This server is disabled. Enable it to make its allowed tools available.</span>}
          </span>
        </p>
        {success.tools.length === 0 && <p className="app-meta m-0 mt-1 pl-4">The server did not advertise any tools.</p>}
        {success.tools.length > 0 && <div className="mt-2">
          <SectionLabel meta={`${success.tools.length} ${success.tools.length === 1 ? "tool" : "tools"}`}><span>Discovered tools</span></SectionLabel>
          <ul className="m-0 grid list-none grid-cols-2 gap-x-4 p-0 lg:grid-cols-4">
            {success.tools.map((tool) => <li key={tool.name} className="flex min-h-11 min-w-0 flex-col justify-center border-t border-[var(--line)] text-xs">
              <span className="truncate font-mono text-[var(--text-1)]">{tool.name}</span>
              <span className="sr-only">: </span>
              <span className="truncate text-[var(--text-3)]">{approvalLabel(tool.approval)}</span>
            </li>)}
          </ul>
        </div>}
      </>}
      {result && <p className="app-meta m-0 mt-2">Last test: {new Date(result.checkedAt).toLocaleString()}. Availability can change.</p>}
    </div>
    <div className="flex min-h-11 flex-wrap items-center gap-2 border-t border-[var(--line)] py-1.5 pr-2 pl-4 max-lg:pl-3">
      <Button type="button" size="sm" variant="secondary" disabled={testing} onClick={() => void run()}>{testing ? "Testing connection..." : "Test connection"}</Button>
      <span className="app-meta max-lg:hidden">Lists tools without running them.</span>
      {actions !== undefined && <span className="ml-auto flex items-center gap-1">{actions}</span>}
    </div>
  </>;
}
