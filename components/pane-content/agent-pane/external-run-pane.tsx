"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { UIMessage } from "ai";
import { useParams } from "next/navigation";
import { useConversationsStore } from "@/hooks/use-conversations";
import { useSessionsStore } from "@/hooks/use-sessions";
import { useUser } from "@/hooks/use-user";
import type { PaneNode } from "@/hooks/use-split-panes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { scopedHref } from "@/lib/scoped-href";
import { presentRunStatus } from "@/lib/run-workspace/status-presentation";
import { projectRunTranscript } from "@/lib/run-workspace/transcript";
import { ChatMessageList } from "./chat-message-list";
import { useExternalRun } from "./use-external-run";
import { RunDeliveryStatus } from "./run-delivery-status";
import { RunCheckpointControls } from "./run-checkpoint-controls";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import { fetchJsonObject } from "@/lib/client-fetch";

export type ExternalRunWorkspaceRenderer = (input: { messages: UIMessage[]; running: boolean; children: ReactNode; onFeedback: (text: string) => void }) => ReactNode;

const DEFAULT_LOADING_TRANSCRIPT = <div role="status" aria-label="Loading conversation" className="space-y-3 p-3"><span className="sr-only">Loading conversation</span><Skeleton className="h-4 w-1/3" /><Skeleton className="h-16 w-3/4" /><Skeleton className="h-20 w-3/4" /></div>;

export function ExternalRunPane({ pane, onStreamingChange, onUpdatePane, workspaceHref, renderTranscript, renderWorkspace, onContinue, loadingTranscript = DEFAULT_LOADING_TRANSCRIPT }: {
  pane: PaneNode & { externalRunId: string };
  onStreamingChange: (value: boolean) => void;
  onUpdatePane?: (updates: Partial<PaneNode>) => void;
  workspaceHref?: string;
  renderTranscript?: (messages: UIMessage[], running: boolean) => ReactNode;
  renderWorkspace?: ExternalRunWorkspaceRenderer;
  onContinue?: (draft: string) => Promise<void>;
  /** Shown in place of the transcript until the run snapshot has loaded. */
  loadingTranscript?: ReactNode;
}) {
  const { scope } = useParams<{ scope: string }>();
  const { user } = useUser();
  const { context, events, status, connection, error, reload, historyReady } = useExternalRun(pane.externalRunId);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const submission = useRef<{ id: string; text: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const presentation = presentRunStatus(status, Boolean(error));
  const running = presentation.running;
  // Until the run snapshot arrives there is no request to show; never project
  // a placeholder prompt as if the user had written it.
  const messages = useMemo(() => context ? [...projectRunTranscript(pane.externalRunId, context.prompt, events, context.status),
    ...(context.guidance ?? []).map(item => ({ id: item.id, role: "user" as const, parts: [{ type: "text" as const, text: `${item.body}\n(${item.status === "received" ? "Saved for the next agent step" : item.status === "delivered" ? "Delivered to agent" : "Not applied before the run stopped"})` }] }))] : [], [context, events, pane.externalRunId]);
  useEffect(() => { onStreamingChange(running); return () => onStreamingChange(false); }, [running, onStreamingChange]);
  useEffect(() => { if (!renderTranscript) endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [events, renderTranscript]);

  async function sendGuidance() {
    if (!text.trim() || sending) return;
    setSending(true);
    if (submission.current?.text !== text.trim()) submission.current = { id: crypto.randomUUID(), text: text.trim() };
    try {
      const response = await fetch(`/api/runs/${pane.externalRunId}/guidance`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(submission.current),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not save guidance");
      setReceipt(data.status === "not_applied" ? "The run finished before this message could be applied." : data.status === "delivered" ? "Guidance delivered to the agent." : "Guidance saved. The agent will receive it at its next step.");
      setText("");
      submission.current = null;
      void reload();
    } catch (cause) { setReceipt(cause instanceof Error ? cause.message : "Could not save guidance"); }
    finally { setSending(false); }
  }

  async function continueChat() {
    if (!context || !user || sending || !historyReady) return;
    setSending(true);
    setReceipt(null);
    try {
    if (onContinue) { await onContinue(text); return; }
    // Resolve before creating or saving the conversation. The store may still
    // contain a startup constant or another workspace's previous selection.
    const settings = await fetchJsonObject<{ default_model?: string }>(
      "/api/settings?surface=chat", "Could not load the workspace default model", {
        headers: getActiveTeamRequestHeaders(),
      }
    );
    if (!settings.default_model) throw new Error("No workspace default model is available");
    const store = useConversationsStore.getState();
    store.setUserId(user.id);
    store.setDefaultModel(settings.default_model);
    const session = useSessionsStore.getState().sessions.find(item => item.externalRunId === pane.externalRunId);
    const id = crypto.randomUUID();
    store.startConversation(pane.id, { id, repoId: context.repo.id, sandboxId: context.sandboxRecordId, workspaceSessionId: session?.id ?? null }, settings.default_model);
    // Tool telemetry is not a model transcript. Preserve its readable summary
    // without inventing tool inputs/results for the next agent turn.
    store.setMessages(pane.id, messages.map(message => ({ ...message, parts: message.parts.flatMap(part =>
      part.type === "text" ? [part] : part.type === "dynamic-tool" ? [{ type: "text" as const, text: `\n${part.toolName}: ${part.state}\n` }] : []
    ) })));
    if (await store.syncToSupabase(pane.id)) onUpdatePane?.({ externalRunId: undefined, conversationId: id });
    else setReceipt("Could not save the conversation. Try again.");
    } catch (cause) {
      setReceipt(cause instanceof Error ? cause.message : "Could not start workspace chat");
    } finally { setSending(false); }
  }

  const content = <>
    <div className="border-border flex items-center gap-2 border-b px-2 py-1.5 text-xs">
      {presentation.kind === "loading" ? <span role="status" aria-label="Loading run status" className="flex items-center gap-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-16" /></span> : <>
        <span role="status">{presentation.label}</span>
        {presentation.kind === "resolved" && <span className="text-muted-foreground">{connection}</span>}
      </>}
      <a className="ml-auto underline" href={scopedHref(scope, `/runs/${pane.externalRunId}?view=details`)}>Run details</a>
    </div>
    {context && (context.deliveryFollowThrough || context.delivery || status === "success") && <RunDeliveryStatus context={context} onRefresh={reload} />}
    {!context ? (error ? null : loadingTranscript) : renderTranscript ? renderTranscript(messages, running) : <ChatMessageList messages={messages} localMsgs={[]} liveConversationRuns={[]} activeCallEvents={[]} isAgentRunning={running} endRef={endRef} />}
    {error && <div role="alert" className="px-2 py-1 text-accent-red">{error}</div>}
    {receipt && <div role="status" className="px-2 py-1 text-xs">{receipt}</div>}
    {status === "awaiting_input" && context ? <RunCheckpointControls key={context.aiCallId} context={context} onRefresh={reload} /> : running && context?.canGuide ? <form className="border-border space-y-2 border-t p-2" onSubmit={event => { event.preventDefault(); void sendGuidance(); }}>
      <Textarea aria-label="Guide this run" placeholder="Add guidance for this run…" value={text} onChange={event => setText(event.target.value)} />
      <Button type="submit" size="sm" disabled={sending || !text.trim()}>{sending ? "Sending…" : "Send guidance"}</Button>
    </form> : !running && status !== "awaiting_input" && context ? <div className="border-border border-t p-2">
      {!historyReady && <p role="status" className="text-muted-foreground mb-2 text-xs">Loading run history before continuing…</p>}
      {workspaceHref ? <Button size="sm" asChild><a href={workspaceHref}>Continue in workspace chat</a></Button> : <Button size="sm" onClick={() => void continueChat()} disabled={sending || !user || !historyReady}>{onContinue ? "Continue in this chat" : "Continue in workspace chat"}</Button>}
    </div> : context ? <p className="text-muted-foreground p-2 text-xs">Watching this run. Open run details for controls.</p> : null}
  </>;
  return renderWorkspace ? renderWorkspace({ messages, running, children: content, onFeedback: feedback => setText(current => [current, feedback].filter(Boolean).join("\n\n")) }) : content;
}
