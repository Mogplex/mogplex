import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  convertToModelMessages,
  streamText,
} from "ai";
import { FlowServiceError } from "@/lib/flows/errors";
import { createFlowAssistantTools } from "@/lib/flows/assistant-tools";
import { listUsableModelIdsForScope } from "@/lib/models/default-model";
import {
  FLOW_ASSISTANT_GRAPH_STATE_PART_TYPE,
  FLOW_ASSISTANT_RESULT_DATA_TYPE,
} from "@/lib/flows/assistant-chat-payload";
import { createDraftAction } from "./assistant-draft-action";
import { createRecentRunsTool } from "./assistant-recent-runs";
import { coerceGraph } from "@/lib/flows/graph";
import { loadOwnedFlow } from "@/lib/flows/server";
import { isFlowsE2ETestMode } from "@/lib/flows/test-store";
import {
  FLOW_ASSISTANT_CHAT_SYSTEM_PROMPT,
  buildFlowAssistantResultData,
} from "@/lib/flows/api-assistant-prompts";
import { resolveFlowAssistantModelId } from "@/lib/flows/assistant-model";
import { resolveUserLanguageModel } from "@/lib/ai-model-resolver";
import { recordAiCallTelemetry } from "@/lib/observability/ai-call-telemetry";
import {
  captureUsage,
  EMPTY_CAPTURED_USAGE,
  fillUsageGaps,
  mergeUsage,
  type CapturedUsage,
} from "@/lib/observability/usage";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { FlowGraph } from "@/lib/types";
import type { Capability } from "@/lib/team-capabilities";
import type { LanguageModelUsage, UIMessage } from "ai";

type AssistantAgent = { id: string; name: string; slug: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function extractLatestFlowAssistantGraphState(
  messages: Parameters<typeof convertToModelMessages>[0]
): FlowGraph | null {
  for (
    let messageIndex = messages.length - 1;
    messageIndex >= 0;
    messageIndex -= 1
  ) {
    const message = messages[messageIndex] as UIMessage;
    if (!Array.isArray(message.parts)) continue;
    for (
      let partIndex = message.parts.length - 1;
      partIndex >= 0;
      partIndex -= 1
    ) {
      const part = message.parts[partIndex];
      if (
        !isRecord(part) ||
        part.type !== FLOW_ASSISTANT_GRAPH_STATE_PART_TYPE ||
        part.state !== "output-available"
      ) {
        continue;
      }
      const output = part.output;
      if (!isRecord(output)) continue;
      return coerceGraph(output.graph);
    }
  }
  return null;
}

async function loadAssistantAgents(userId: string): Promise<AssistantAgent[]> {
  const { data: agents, error } = await supabaseAdmin
    .from("agents")
    .select("id, name, slug")
    .eq("user_id", userId)
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return (agents ?? []).map((agent) => ({
    id: agent.id as string,
    name: agent.name as string,
    slug: agent.slug as string,
  }));
}

export type StreamFlowAssistantChatDeps = {
  isTestMode: () => boolean;
  loadOwnedFlow: (
    userId: string,
    flowId: string
  ) => Promise<{ name: string } | null>;
  loadAgents: (userId: string) => Promise<AssistantAgent[]>;
  resolveModelId: typeof resolveFlowAssistantModelId;
  resolveUserLanguageModel: typeof resolveUserLanguageModel;
  listUsableModelIds: (
    userId: string,
    teamId: string | null
  ) => Promise<string[]>;
  recordAiCallTelemetry: typeof recordAiCallTelemetry;
};

const defaultDeps: StreamFlowAssistantChatDeps = {
  isTestMode: isFlowsE2ETestMode,
  loadOwnedFlow,
  loadAgents: loadAssistantAgents,
  resolveModelId: resolveFlowAssistantModelId,
  resolveUserLanguageModel,
  listUsableModelIds: (userId, teamId) =>
    listUsableModelIdsForScope(userId, { teamId }),
  recordAiCallTelemetry,
};

export type StreamFlowAssistantChatInput = {
  userId: string;
  flowId: string;
  teamId?: string | null;
  capabilities?: ReadonlySet<Capability>;
  /** The model picked in the composer; null runs the user's default. */
  model?: string | null;
  messages: Parameters<typeof convertToModelMessages>[0];
};

/**
 * Streams a multi-turn chat for the in-canvas Flow assistant. The turn runs on
 * the user's chosen model through resolveUserLanguageModel (their key, or the
 * hosted gateway against their Mogplex balance) and is recorded as an ai_calls
 * row for that user and team, which cost reconciliation debits. The working
 * graph is sent as a one-turn data part so later requests can prune it.
 */
export function createStreamFlowAssistantChat(
  overrides: Partial<StreamFlowAssistantChatDeps> = {}
) {
  const deps: StreamFlowAssistantChatDeps = { ...defaultDeps, ...overrides };

  return async function streamFlowAssistantChat(
    input: StreamFlowAssistantChatInput
  ): Promise<Response> {
    if (deps.isTestMode()) {
      throw new FlowServiceError(
        "FLOW_NOT_FOUND",
        "Flow assistant chat is not available in test mode"
      );
    }

    const flow = await deps.loadOwnedFlow(input.userId, input.flowId);
    if (!flow) {
      throw new FlowServiceError("FLOW_NOT_FOUND", "Flow not found");
    }

    const teamId = input.teamId ?? null;
    const [allowedAgents, modelId] = await Promise.all([
      deps.loadAgents(input.userId),
      deps.resolveModelId(input.userId, input.model),
    ]);

    // No fallback to another model here: a failure to resolve (no key, no
    // balance, team policy) is the answer for this request.
    const { model, providerOptions } = await deps.resolveUserLanguageModel(
      input.userId,
      modelId,
      {
        gatewayContext: {
          userId: input.userId,
          tags: ["surface:flow_assistant", `flow:${input.flowId}`],
        },
        teamId,
        capabilities: input.capabilities,
      }
    );

    const graph = extractLatestFlowAssistantGraphState(input.messages);
    const allowedModelIds = await deps
      .listUsableModelIds(input.userId, teamId)
      .catch((error) => {
        console.error(
          "[flows] failed to load usable models for assistant",
          error
        );
        return [] as string[];
      });
    const { tools, getResult } = createFlowAssistantTools({
      initialGraph: graph,
      allowedAgents,
      allowedModelIds,
      includeGraphStateTool: true,
    });

    const draftAction = createDraftAction(input.messages, graph, getResult);
    const startedAtMs = Date.now();
    const startedAt = new Date(startedAtMs).toISOString();
    const observedStepUsages: CapturedUsage[] = [];
    const result = streamText({
      model,
      providerOptions,
      instructions: [
        FLOW_ASSISTANT_CHAT_SYSTEM_PROMPT,
        `Current flow name: ${flow.name}`,
        `Available agents: ${JSON.stringify(allowedAgents)}`,
      ].join("\n\n"),
      messages: await convertToModelMessages(input.messages),
      allowSystemInMessages: true,
      tools: {
        ...tools,
        applyToDraft: draftAction.tool,
        getRecentRuns: createRecentRunsTool(input.userId, input.flowId),
      },
      stopWhen: () => draftAction.decision() !== null,
      async onStepEnd(event) {
        observedStepUsages.push(
          captureUsage(event.usage, event.providerMetadata)
        );
      },
      async onEnd({ totalUsage, providerMetadata, finishReason, steps }) {
        const observedUsage = observedStepUsages.reduce(
          (usage, stepUsage) => mergeUsage(usage, stepUsage),
          EMPTY_CAPTURED_USAGE
        );
        const totalCapturedUsage = captureUsage(
          totalUsage as LanguageModelUsage | undefined,
          providerMetadata
        );
        await deps.recordAiCallTelemetry({
          userId: input.userId,
          type: "agent",
          model: modelId,
          usage: fillUsageGaps(
            {
              ...totalCapturedUsage,
              generationId:
                observedUsage.generationId ?? totalCapturedUsage.generationId,
              generationIds: [
                ...new Set([
                  ...observedUsage.generationIds,
                  ...totalCapturedUsage.generationIds,
                ]),
              ],
            },
            observedUsage
          ),
          startedAtMs,
          startedAt,
          status: finishReason === "error" ? "failed" : "success",
          error:
            finishReason === "error" ? "Flow assistant stream failed" : null,
          metadata: {
            surface: "flow_assistant",
            team_id: teamId,
            flow_id: input.flowId,
            mode: "chat",
            finish_reason: finishReason,
            step_count: steps.length,
          },
          logPrefix: "[flow-assistant]",
        });
      },
    });

    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        const uiStream = result.toUIMessageStream({ sendFinish: false });
        for await (const part of uiStream) {
          writer.write(part);
        }
        const finishReason = await result.finishReason;
        const decision = draftAction.decision();
        const data =
          decision ?? buildFlowAssistantResultData(getResult(), graph);
        if (
          (data.graph || decision) &&
          (finishReason === "stop" || finishReason === "tool-calls")
        ) {
          writer.write({
            type: FLOW_ASSISTANT_RESULT_DATA_TYPE,
            data,
          });
        }
        const messageMetadata =
          !data.graph || finishReason === "tool-calls"
            ? undefined
            : {
                flowAssistant: {
                  summary: data.summary,
                  finalized: data.finalized,
                  valid: data.valid,
                  errors: data.errors,
                },
              };
        writer.write({
          type: "finish",
          finishReason,
          ...(messageMetadata ? { messageMetadata } : {}),
        });
      },
    });
    return createUIMessageStreamResponse({ stream });
  };
}

export const streamFlowAssistantChat = createStreamFlowAssistantChat();
