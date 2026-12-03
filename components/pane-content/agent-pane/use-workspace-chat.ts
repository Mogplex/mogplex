"use client";

import { useMemo } from "react";
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import {
  markInterruptedChatResponse,
  WorkspaceChatTransport,
} from "@/lib/agents/chat-stream";
import { throwIfModelNotEnabledResponse } from "@/lib/models/model-not-enabled";

export function useWorkspaceChat(id: string, messages: UIMessage[]) {
  const transport = useMemo(
    () =>
      new WorkspaceChatTransport({
        api: "/api/chat",
        headers: () => getActiveTeamRequestHeaders(),
        // A disabled-model rejection carries readable copy for the composer.
        fetch: async (input, init) => {
          const response = await globalThis.fetch(input, init);
          await throwIfModelNotEnabledResponse(response);
          return response;
        },
      }),
    []
  );
  const chat = useChat({
    id,
    messages,
    transport,
    onFinish({ message, isAbort, isDisconnect, isError }) {
      if (isAbort || isDisconnect || isError) {
        chat.setMessages((current) =>
          markInterruptedChatResponse(current, message.id)
        );
      }
    },
  });
  return chat;
}
