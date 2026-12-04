"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import {
  FLOW_ASSISTANT_GRAPH_STATE_TOOL,
  readFlowAssistantResult,
  type FlowAssistantResultData,
  sanitizeFlowAssistantMessagesForRequest,
  shouldContinueFlowAssistantAfterToolCall,
} from "@/lib/flows/assistant-chat-payload";
import type { FlowGraphPatch } from "@/lib/flows/graph-patch";
import type { FlowGraph } from "@/lib/types";
import type { FlowPatchProposal } from "@/components/panes/flows-pane/use-flow-graph-overlay";

export type DraftDiff = {
  base: FlowGraph;
  next: FlowGraph;
  patch: FlowGraphPatch;
};
export type DraftOutcome = { text: string; diff?: DraftDiff };
export type FlowChatMessage = UIMessage<{ draftDiff?: DraftDiff }>;
export type CanvasSnapshot = { graph: FlowGraph; source: "draft" | "proposal" };

type AddGraphStateToolResult = (input: {
  tool: typeof FLOW_ASSISTANT_GRAPH_STATE_TOOL;
  toolCallId: string;
  output: CanvasSnapshot;
}) => Promise<void>;

export function messageText(message: UIMessage | undefined) {
  if (!message) return "";
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

/**
 * The assistant conversation behind the composer. Completed turns may answer,
 * preview a graph, or apply a directed change. The model reads the
 * graph it is editing through the `getGraphState` client tool, which answers
 * with the pending proposal while one is open so a refinement builds on it.
 * Every request names the model the composer picked, including the automatic
 * continuations after a tool call, so a turn never changes model mid-way.
 */
export function useFlowAssistantChat({
  flowId,
  graph,
  pending,
  onApply,
  onPropose,
  modelId,
}: {
  flowId: string;
  graph: FlowGraph;
  pending: boolean;
  onApply: (
    result: FlowAssistantResultData,
    snapshot: CanvasSnapshot
  ) => DraftOutcome;
  onPropose: (proposal: FlowPatchProposal) => void;
  modelId: string | null;
}) {
  const turnCanvas = useRef({
    graph,
    source: pending ? "proposal" : "draft",
  } satisfies CanvasSnapshot);
  const [finishedMessage, setFinishedMessage] =
    useState<FlowChatMessage | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `/api/flows/${flowId}/chat`,
        headers: () => getActiveTeamRequestHeaders(),
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            model: modelId,
            messages: sanitizeFlowAssistantMessagesForRequest(messages),
          },
        }),
      }),
    // useChat sends through the latest transport, so a new pick applies to
    // the next request, continuations included.
    [flowId, modelId]
  );

  let addGraphStateToolResult: AddGraphStateToolResult | null = null;
  const chat = useChat<FlowChatMessage>({
    onFinish: ({ message, isAbort, isDisconnect, isError, finishReason }) => {
      const complete = finishReason === "stop" || finishReason === "tool-calls";
      setFinishedMessage(
        complete && !isAbort && !isDisconnect && !isError ? message : null
      );
    },
    transport,
    id: `flow-assistant-${flowId}`,
    onToolCall: ({ toolCall }) => {
      if (toolCall.toolName !== FLOW_ASSISTANT_GRAPH_STATE_TOOL) return;
      if (!addGraphStateToolResult) {
        throw new Error(
          "Flow assistant graph-state tool result handler missing."
        );
      }
      void addGraphStateToolResult({
        tool: FLOW_ASSISTANT_GRAPH_STATE_TOOL,
        toolCallId: toolCall.toolCallId,
        output: turnCanvas.current,
      });
    },
    sendAutomaticallyWhen: shouldContinueFlowAssistantAfterToolCall,
  });
  addGraphStateToolResult =
    chat.addToolResult as unknown as AddGraphStateToolResult;

  const { messages, status, setMessages, sendMessage } = chat;
  const busy = status === "submitted" || status === "streaming";
  const recordOutcome = useCallback(
    ({ text, diff }: DraftOutcome) => {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          parts: [{ type: "text", text }],
          metadata: { draftDiff: diff },
        },
      ]);
    },
    [setMessages]
  );

  const proposedMessageIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      busy ||
      !finishedMessage ||
      proposedMessageIdRef.current === finishedMessage.id
    )
      return;
    const result = readFlowAssistantResult(finishedMessage);
    if (!result) return;
    proposedMessageIdRef.current = finishedMessage.id;
    if (result.action === "apply" && result.valid) {
      recordOutcome(onApply(result, turnCanvas.current));
      return;
    }
    if (!result.graph) return;
    onPropose({
      request: messageText(
        messages.findLast((message) => message.role === "user")
      ),
      summary: result.summary,
      valid: result.valid,
      errors: result.errors,
      graph: result.graph,
    });
  }, [busy, finishedMessage, messages, onPropose, onApply, recordOutcome]);

  const send = useCallback(
    (text: string, files: FileUIPart[]) => {
      const trimmed = text.trim();
      if ((!trimmed && files.length === 0) || busy || !modelId) {
        return false;
      }
      setFinishedMessage(null);
      turnCanvas.current = { graph, source: pending ? "proposal" : "draft" };
      void sendMessage(
        files.length > 0 ? { text: trimmed, files } : { text: trimmed }
      );
      return true;
    },
    [busy, modelId, graph, pending, sendMessage]
  );

  return {
    busy,
    messages,
    error: chat.error,
    stop: chat.stop,
    send,
    recordOutcome,
  };
}
