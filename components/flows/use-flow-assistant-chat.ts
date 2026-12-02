"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import {
  FLOW_ASSISTANT_GRAPH_STATE_TOOL,
  readFlowAssistantResult,
  sanitizeFlowAssistantMessagesForRequest,
  shouldContinueFlowAssistantAfterToolCall,
} from "@/lib/flows/assistant-chat-payload";
import type { FlowGraph } from "@/lib/types";
import type { FlowPatchProposal } from "@/components/panes/flows-pane/use-flow-graph-overlay";

type AddGraphStateToolResult = (input: {
  tool: typeof FLOW_ASSISTANT_GRAPH_STATE_TOOL;
  toolCallId: string;
  output: { graph: FlowGraph };
}) => Promise<void>;

function messageText(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

/**
 * The assistant conversation behind the composer. Each finished turn that
 * carries a graph becomes a proposal for the canvas; the model reads the
 * graph it is editing through the `getGraphState` client tool, which answers
 * with the pending proposal while one is open so a refinement builds on it.
 */
export function useFlowAssistantChat({
  flowId,
  graph,
  onPropose,
}: {
  flowId: string;
  graph: FlowGraph;
  onPropose: (proposal: FlowPatchProposal) => void;
}) {
  const graphRef = useRef(graph);
  useEffect(() => {
    graphRef.current = graph;
  }, [graph]);
  const onProposeRef = useRef(onPropose);
  useEffect(() => {
    onProposeRef.current = onPropose;
  }, [onPropose]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `/api/flows/${flowId}/chat`,
        headers: () => getActiveTeamRequestHeaders(),
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            messages: sanitizeFlowAssistantMessagesForRequest(messages),
          },
        }),
      }),
    [flowId]
  );

  let addGraphStateToolResult: AddGraphStateToolResult | null = null;
  const chat = useChat({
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
        output: { graph: graphRef.current },
      });
    },
    sendAutomaticallyWhen: shouldContinueFlowAssistantAfterToolCall,
  });
  addGraphStateToolResult =
    chat.addToolResult as unknown as AddGraphStateToolResult;

  const { messages, status, setMessages, sendMessage } = chat;
  const busy = status === "submitted" || status === "streaming";
  const requests = useMemo(
    () =>
      messages
        .filter((message) => message.role === "user")
        .map(messageText)
        .filter(Boolean),
    [messages]
  );
  const lastAssistant = useMemo(
    () =>
      [...messages].reverse().find((message) => message.role === "assistant") ??
      null,
    [messages]
  );

  const proposedMessageIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      busy ||
      !lastAssistant ||
      proposedMessageIdRef.current === lastAssistant.id
    )
      return;
    const result = readFlowAssistantResult(lastAssistant);
    if (!result?.graph) return;
    proposedMessageIdRef.current = lastAssistant.id;
    onProposeRef.current({
      request: requests[0] ?? "",
      summary: result.summary,
      valid: result.valid,
      errors: result.errors,
      graph: result.graph,
    });
  }, [busy, lastAssistant, requests]);

  const send = useCallback(
    (text: string, options: { fresh: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return false;
      if (options.fresh) setMessages([]);
      void sendMessage({ text: trimmed });
      return true;
    },
    [busy, sendMessage, setMessages]
  );

  const reset = useCallback(() => {
    proposedMessageIdRef.current = null;
    setMessages([]);
  }, [setMessages]);

  // A turn that finished without a graph is an answer, not a patch.
  const reply =
    !busy && lastAssistant && !readFlowAssistantResult(lastAssistant)?.graph
      ? lastAssistant
      : null;

  return {
    busy,
    requests,
    reply,
    error: chat.error,
    stop: chat.stop,
    send,
    reset,
  };
}
