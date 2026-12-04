import { tool, type UIMessage } from "ai";
import { z } from "zod";
import type { FlowGraph } from "@/lib/types";
import type { FlowAssistantResultData } from "./assistant-chat-payload";
import type { FlowAssistantResult } from "./assistant-tools";
import { buildFlowAssistantResultData } from "./api-assistant-prompts";
import { validateFlowGraph } from "./graph";

function normalizeDirection(text: string) {
  return text.trim().replace(/\s+/g, " ");
}

/** Captures the validated draft edit. Only the open editor can apply it. */
export function createDraftAction(
  messages: ReadonlyArray<Pick<UIMessage, "role" | "parts">>,
  base: FlowGraph | null,
  getResult: () => FlowAssistantResult
) {
  const direction = messages
    .findLast((message) => message.role === "user")
    ?.parts.filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
  const expectedDirection = normalizeDirection(direction ?? "");
  let decision: FlowAssistantResultData | null = null;
  return {
    decision: () => decision,
    tool: tool({
      description:
        "Finish a directed edit or apply the proposal the user just approved. Quote their direction from the latest message. Call after all editing tools have finished. For discussion, questions and preview requests, leave the draft alone.",
      inputSchema: z.object({
        direction: z
          .string()
          .min(1)
          .describe(
            "The complete text of the latest user message directing this action."
          ),
        summary: z
          .string()
          .trim()
          .min(1)
          .describe("A short description of the agreed edit."),
      }),
      execute: async ({ direction: quote, summary }) => {
        if (
          !expectedDirection ||
          expectedDirection !== normalizeDirection(quote)
        ) {
          return {
            error: "The latest user message must direct or approve this edit.",
          };
        }
        const working = getResult();
        if (!working.hydrated || !base)
          return { error: "Read the live canvas with getGraphState first." };
        const data = buildFlowAssistantResultData(working, base);
        // An unchanged working graph can be the exact pending proposal the
        // user approved. It still needs to pass runnable validation.
        const validation = validateFlowGraph(data.graph ?? base, {
          requireRunnableConfig: true,
        });
        if (!data.valid || !validation.valid)
          return { error: data.errors ?? validation.errors };
        decision = { ...data, action: "apply", summary };
        return { ok: true };
      },
    }),
  };
}
