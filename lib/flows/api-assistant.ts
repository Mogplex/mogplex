import { generateText } from "ai";
import { FlowServiceError } from "@/lib/flows/errors";
import { createFlowAssistantTools } from "@/lib/flows/assistant-tools";
import { listUsableModelIdsForScope } from "@/lib/models/default-model";
import { coerceGraph, validateFlowGraph } from "@/lib/flows/graph";
import {
  assertOwnedFlowGraphAgents,
  loadOwnedFlow as loadOwnedFlowProd,
} from "@/lib/flows/server";
import {
  isFlowsE2ETestMode,
  generateFlowAssistantSuggestion as generateFlowAssistantSuggestionTest,
} from "@/lib/flows/test-store";
import {
  FLOW_ASSISTANT_SYSTEM_PROMPT,
  mergeFlowAssistantUsage,
  flowAssistantIncompleteError,
} from "@/lib/flows/api-assistant-prompts";
import { resolveFlowAssistantModelId } from "@/lib/flows/assistant-model";
import { resolveUserLanguageModel } from "@/lib/ai-model-resolver";
import { recordAiCallTelemetry } from "@/lib/observability/ai-call-telemetry";
import { captureUsage, type CapturedUsage } from "@/lib/observability/usage";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { FlowGraph } from "@/lib/types";
import { unwrapRowsOrThrow } from "@/lib/flows/supabase-result";
import type { Capability } from "@/lib/team-capabilities";

export async function generateFlowAssistantSuggestion(input: {
  userId: string;
  flowId: string;
  teamId?: string | null;
  capabilities?: ReadonlySet<Capability>;
  message: string;
  graph: FlowGraph;
  /** The model the caller picked; null runs the user's default. */
  model?: string | null;
}) {
  if (isFlowsE2ETestMode()) {
    return generateFlowAssistantSuggestionTest(input);
  }

  const flow = await loadOwnedFlowProd(input.userId, input.flowId);
  if (!flow) {
    throw new FlowServiceError("FLOW_NOT_FOUND", "Flow not found");
  }

  const agents = unwrapRowsOrThrow(
    await supabaseAdmin
      .from("agents")
      .select("id, name, slug")
      .eq("user_id", input.userId)
      .order("name", { ascending: true })
  );

  const gatewayContext = {
    userId: input.userId,
    tags: ["surface:flow_assistant", `flow:${input.flowId}`],
  };
  const modelId = await resolveFlowAssistantModelId(input.userId, input.model);
  const { model, providerOptions } = await resolveUserLanguageModel(
    input.userId,
    modelId,
    {
      gatewayContext,
      teamId: input.teamId ?? null,
      capabilities: input.capabilities,
    }
  );

  const allowedAgents = agents.map((agent) => ({
    id: agent.id as string,
    name: agent.name as string,
    slug: agent.slug as string,
  }));

  const allowedModelIds = await listUsableModelIdsForScope(input.userId, {
    teamId: input.teamId ?? null,
  }).catch((error) => {
    console.error("[flows] failed to load usable models for assistant", error);
    return [] as string[];
  });

  const { tools, getResult } = createFlowAssistantTools({
    initialGraph: input.graph,
    allowedAgents,
    allowedModelIds,
  });

  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const observedStepUsages: CapturedUsage[] = [];
  const generation = await generateText({
    model,
    providerOptions,
    instructions: FLOW_ASSISTANT_SYSTEM_PROMPT,
    prompt: [
      `User request: ${input.message}`,
      `Current flow name: ${flow.name}`,
      `Current graph JSON: ${JSON.stringify(input.graph)}`,
      `Available agents: ${JSON.stringify(allowedAgents)}`,
      "When the flow is correct and connected from start to end, call finalize with a short summary. Do not emit prose — call tools only.",
    ].join("\n\n"),
    tools,
    stopWhen: () => false,
    onStepEnd(event) {
      observedStepUsages.push(
        captureUsage(event.usage, event.providerMetadata)
      );
    },
  });
  await recordAiCallTelemetry({
    userId: input.userId,
    type: "agent",
    model: modelId,
    usage: mergeFlowAssistantUsage(observedStepUsages, generation),
    startedAtMs,
    startedAt,
    status: "success",
    metadata: {
      surface: "flow_assistant",
      team_id: input.teamId ?? null,
      flow_id: input.flowId,
      mode: "suggestion",
      finish_reason: generation.finishReason,
      step_count: generation.steps.length,
    },
    logPrefix: "[flow-assistant]",
  });

  const result = getResult();
  if (!result.done) {
    throw flowAssistantIncompleteError();
  }

  const graph = coerceGraph(result.graph);
  const validation = validateFlowGraph(graph, { requireRunnableConfig: true });
  if (!validation.valid) {
    throw new FlowServiceError(
      "FLOW_ASSISTANT_INVALID_GRAPH",
      "Assistant produced an invalid flow graph",
      { details: validation.errors }
    );
  }

  await assertOwnedFlowGraphAgents(input.userId, graph);

  return {
    summary: result.summary ?? "",
    graph,
  };
}
