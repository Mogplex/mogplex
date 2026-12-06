"use client";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { UIMessage } from "ai";
import { ExternalRunPane, type ExternalRunWorkspaceRenderer } from "@/components/pane-content/agent-pane/external-run-pane";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import { fetchJsonObject } from "@/lib/client-fetch";
import { buildCombinedTimeline } from "./build-combined-timeline";
import { Timeline } from "./timeline";
import { ControlConversationLoading } from "./control-load-state";

const reportStreaming = () => {};
const loadingTranscript = <ControlConversationLoading />;

function renderControlTranscript(messages: UIMessage[], running: boolean) {
  return <ControlTranscript messages={messages} running={running} />;
}

function ControlTranscript({ messages, running }: { messages: UIMessage[]; running: boolean }) {
  const events = useMemo(() => buildCombinedTimeline([], messages), [messages]);
  // projectRunTranscript cannot emit approval or worktree/delegate events, so these callbacks are unreachable.
  return <Timeline
    events={events}
    worktrees={[]}
    getWorktree={() => undefined}
    onApprove={() => {}}
    pending={running}
    recordedRun
  />;
}

/** Show the original durable run; selecting a Slack conversation never launches work. */
export function ExternalRunConversation({ session, renderWorkspace, onContinued, headerAction }: {
  session: ControlSessionSummary & { external_run_id: string };
  renderWorkspace: ExternalRunWorkspaceRenderer;
  onContinued: (draft: string) => Promise<void>;
  /** Trailing header control, such as the button that reopens the task tools. */
  headerAction?: ReactNode;
}) {
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="control-external-run">
    <header className="control-external-head flex items-center gap-3 border-b border-border px-4 py-3 text-sm">
      <span className="text-muted-foreground">{session.project}</span>
      <h1 className="min-w-0 flex-1 truncate font-medium">{session.title}</h1>
      {headerAction}
    </header>
    <ExternalRunPane
      key={session.external_run_id}
      pane={{
        id: `control-${session.id}`, externalRunId: session.external_run_id,
        type: "agent", name: session.title, lines: [], status: "idle",
      }}
      onStreamingChange={reportStreaming}
      renderWorkspace={renderWorkspace}
      onContinue={async draft => {
        await fetchJsonObject(`/api/control/runs/${session.external_run_id}`, "Could not continue this session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ continue: true }) });
        if (active.current) await onContinued(draft);
      }}
      renderTranscript={renderControlTranscript}
      loadingTranscript={loadingTranscript}
    />
  </div>;
}
