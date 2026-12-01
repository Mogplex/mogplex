"use client";

import { useMemo } from "react";
import type { UIMessage } from "ai";
import {
  buildCommandsTabEntries,
  type CommandsTabEntry,
  type LiveOperatorCommandView,
} from "@/lib/control/commands-tab";
import { formatDuration } from "@/lib/control/operator-commands";

const STATUS: Record<
  CommandsTabEntry["state"],
  { label: string; dot: string; text: string }
> = {
  running: {
    label: "Running",
    dot: "bg-accent-blue animate-pulse",
    text: "text-accent-blue",
  },
  done: {
    label: "Complete",
    dot: "bg-accent-green",
    text: "text-ink-400",
  },
  failed: {
    label: "Failed",
    dot: "bg-accent-red",
    text: "text-accent-red",
  },
  unconfirmed: {
    label: "Unconfirmed",
    dot: "bg-accent-amber",
    text: "text-accent-amber",
  },
};

const SANDBOX_TITLE: Record<CommandsTabEntry["state"], string> = {
  running: "Starting sandbox",
  done: "Sandbox ready",
  failed: "Sandbox failed",
  unconfirmed: "Sandbox state unconfirmed",
};

const SANDBOX_FALLBACK: Record<CommandsTabEntry["state"], string> = {
  running: "Automatic recovery will continue through any active cleanup…",
  done: "Sandbox state updated.",
  failed: "Sandbox failed to start.",
  unconfirmed: "Sandbox state could not be confirmed.",
};

const COMMAND_FALLBACK: Record<CommandsTabEntry["state"], string> = {
  running: "Command is running…",
  done: "Command completed.",
  failed: "Command failed.",
  unconfirmed: "The command's result could not be confirmed.",
};

const SOURCE_LABEL: Record<CommandsTabEntry["source"], string> = {
  agent: "Agent",
  operator: "You",
};

function TerminalRow({ entry }: { entry: CommandsTabEntry }) {
  const status = STATUS[entry.state];
  const title =
    entry.kind === "sandbox" ? SANDBOX_TITLE[entry.state] : entry.command;
  const fallback =
    entry.kind === "sandbox"
      ? SANDBOX_FALLBACK[entry.state]
      : COMMAND_FALLBACK[entry.state];
  const facts = [
    typeof entry.exitCode === "number" ? `exit ${entry.exitCode}` : null,
    typeof entry.durationMs === "number" ? formatDuration(entry.durationMs) : null,
  ].filter(Boolean);

  return (
    <div className="min-w-0 py-2.5 first:pt-0 last:pb-0" data-command-source={entry.source}>
      {entry.workerBranch && <p className="text-ink-500 mb-1 break-all font-mono text-[10px]">{entry.workerBranch}</p>}
      <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
        <span aria-hidden="true" className="text-ink-500">
          {entry.kind === "command" ? "$" : "#"}
        </span>
        <span
          className="text-ink-200 min-w-0 flex-1 truncate"
          title={title ?? undefined}
        >
          {title}
        </span>
        <span className="text-ink-400 shrink-0 rounded border border-ink-700 px-1.5 font-sans text-[10px]">
          {SOURCE_LABEL[entry.source]}
        </span>
        {facts.length > 0 && <span className="text-ink-400 shrink-0">{facts.join(" · ")}</span>}
        <span className={`flex shrink-0 items-center gap-1.5 ${status.text}`}>
          <span
            aria-hidden="true"
            className={`size-1.5 rounded-full ${status.dot}`}
          />
          {status.label}
        </span>
      </div>
      <div className="text-ink-400 mt-1.5 space-y-0.5 pl-4 font-mono text-[11px] leading-5">
        {(entry.lines.length > 0 ? entry.lines : [fallback]).map(
          (line, index) => (
            <div key={`${entry.id}-${index}`} className="break-words">
              {line}
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** Command output for the current request: the agent's commands and the ones you ran. */
export function TerminalActivity({ messages, live }: { messages: UIMessage[]; live: LiveOperatorCommandView[] }) {
  const entries = useMemo(() => buildCommandsTabEntries(messages, live), [messages, live]);
  return <div className="space-y-2 p-4 text-sm" data-testid="control-terminal-activity" aria-label="Command output">
    <p className="mb-3 text-xs text-muted-foreground">Commands for the current request, run by the agent or by you from Add action.</p>
    {entries.length ? entries.map(entry => <TerminalRow key={entry.id} entry={entry} />) : <p className="text-muted-foreground">No commands recorded for this session yet.</p>}
  </div>;
}
