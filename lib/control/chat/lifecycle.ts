import type { LanguageModelUsage, ProviderMetadata } from "ai";
import {
  appendAiCallEvent,
  buildAiCallCompletionUpdate,
  safeAppendAiCallEvent,
  updateAiCallIfActive,
  finalizeAiCallAsCancelledIfActive,
  recordUsageOnFinalizedAiCall,
} from "@/lib/interactive-runs";
import { captureUsage } from "@/lib/observability/usage";
import { releaseLimitClaimIfNeeded } from "./context";
import { summarizeToolCalls } from "./telemetry";
import type { ActiveControlCall, ControlChatRunScope } from "./types";

/**
 * Mark a Control run as streaming and emit appropriate events.
 */
export async function markControlRunStreaming(
  activeCall: ActiveControlCall,
  userId: string,
  scope: ControlChatRunScope,
  resolvedModel: string,
  enableTools: boolean
) {
  await appendAiCallEvent({
    aiCallId: activeCall.id,
    userId,
    conversationId: scope.conversationId,
    repoId: scope.repoId,
    eventType: "started",
    message: "Control run started",
    payload: {
      model: resolvedModel,
      tool_enabled: enableTools,
      mission_id: scope.missionId,
    },
  });

  if (!(await updateAiCallIfActive(activeCall.id, { status: "streaming" })))
    throw new Error("The Control turn is no longer active.");
  await appendAiCallEvent({
    aiCallId: activeCall.id,
    userId,
    conversationId: scope.conversationId,
    repoId: scope.repoId,
    eventType: "status_changed",
    message: "Control run streaming",
    payload: { from: "pending", to: "streaming" },
  });
}

/**
 * Determine the finish state based on finish reason.
 */
export function getControlRunFinishState(
  finishReason: string | null | undefined,
  terminalFailure?: string | null
): {
  status: "success" | "failed";
  error: string | null;
  eventType: "finished" | "failed";
  message: string;
} {
  const status =
    finishReason === "error" || terminalFailure ? "failed" : "success";
  return {
    status,
    error:
      terminalFailure ??
      (finishReason === "error" ? "Stream finished with error" : null),
    eventType: status === "failed" ? "failed" : ("finished" as const),
    message:
      status === "failed" ? "Control run failed" : "Control run finished",
  };
}

/**
 * Translate a sandbox launch result into a terminal-state update.
 * `undefined` preserves the current state for another tool, `null` clears an
 * earlier sandbox failure, and a string records the latest launch failure.
 */
export function getSandboxStartTerminalFailure(event: {
  success: boolean;
  output?: unknown;
  toolCall: { toolName: string };
}): string | null | undefined {
  if (event.toolCall.toolName !== "sandbox_start") return undefined;
  if (!event.success) return "Sandbox startup failed.";
  if (
    event.output === null ||
    typeof event.output !== "object" ||
    Array.isArray(event.output)
  ) {
    return null;
  }
  const output = event.output as Record<string, unknown>;
  if (typeof output.error === "string" || output.status === "error") {
    // Selection and ownership mismatches are expected, recoverable outcomes:
    // the assistant can ask the user for the intended repository or sandbox.
    // Preserve any earlier hard launch failure until a sandbox actually starts.
    if (
      output.reason === "multiple_sandboxes" ||
      output.reason === "repo_mismatch"
    ) {
      return undefined;
    }
    // A real launch failure is terminal for this run even if the assistant
    // later explains it coherently. Only a later successful sandbox_start
    // clears the failure state.
    return "Sandbox startup failed.";
  }
  return null;
}

/** Keep the terminal state aligned with the most recent sandbox launch. */
export function updateSandboxStartTerminalFailure(
  currentFailure: string | null,
  event: Parameters<typeof getSandboxStartTerminalFailure>[0]
) {
  const nextFailure = getSandboxStartTerminalFailure(event);
  return nextFailure === undefined ? currentFailure : nextFailure;
}

/** Preserve an earlier tool root cause when the response stream also fails. */
export function getControlStreamTerminalFailure(
  terminalFailure: string | null
) {
  return terminalFailure ?? "Control response stream failed.";
}

type ControlCompletionUpdate = ReturnType<typeof buildAiCallCompletionUpdate>;

/** The worker's non-empty usage columns; undefined ones stay out of the update. */
function storedUsageColumns(
  update: ControlCompletionUpdate
): Parameters<typeof recordUsageOnFinalizedAiCall>[1] {
  return {
    input_tokens: update.input_tokens ?? undefined,
    output_tokens: update.output_tokens ?? undefined,
    cache_read_input_tokens: update.cache_read_input_tokens ?? undefined,
    cache_creation_input_tokens:
      update.cache_creation_input_tokens ?? undefined,
    reasoning_tokens: update.reasoning_tokens ?? undefined,
    gateway_generation_id: update.gateway_generation_id ?? undefined,
    gateway_generation_ids: update.gateway_generation_ids?.length
      ? update.gateway_generation_ids
      : undefined,
    tool_calls_count: update.tool_calls_count || undefined,
  };
}

type StoredUsageColumns = ReturnType<typeof storedUsageColumns>;

/** True when the worker holds any token count or generation id to record. */
function hasUsageColumns(columns: StoredUsageColumns) {
  return Object.entries(columns).some(
    ([column, value]) => column !== "tool_calls_count" && value != null
  );
}

/**
 * Writes this worker's usage onto a Control call that another path finalized
 * first: the call cancel route closes Control calls at once, and the zombie
 * reaper fails stale ones. Both copy only the usage already stored, so the
 * generations the worker captured after that would stay unpriced. Best effort:
 * a failed write is logged and changes nothing else. Only the usage columns
 * are written, and only those the worker holds: an empty value never erases
 * what the finalizing path stored. Metadata belongs to that path. Cost
 * reconciliation prices from the `gateway_generation_ids` column.
 * Not covered: a stream that ends naturally while the row is still streaming
 * but already `cancel_requested`. Neither the worker's write nor this one
 * matches then. Writing onto that row would not help: the cancel route then
 * finalizes from the snapshot it read when it requested the cancel.
 */
async function recordUsageOnControlCallFinalizedElsewhere(
  aiCallId: string,
  update: ControlCompletionUpdate
) {
  const columns = storedUsageColumns(update);
  if (!hasUsageColumns(columns)) return;
  try {
    await recordUsageOnFinalizedAiCall(aiCallId, columns);
  } catch (error) {
    console.error("[control/chat] failed to record usage on finalized call", {
      aiCallId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Finalize a Control run that was cancelled (aborted).
 */
export async function finalizeCancelledControlRun(input: {
  activeCall: ActiveControlCall;
  userId: string;
  scope: ControlChatRunScope;
  limitClaimId: string | null;
  callStartedAt: string;
  steps: Array<{
    toolCalls?: Array<{ toolName: string; input?: unknown }>;
    toolResults?: unknown[];
  }>;
}) {
  await releaseLimitClaimIfNeeded(input.userId, input.limitClaimId);

  const toolCalls = summarizeToolCalls(input.steps);
  const update = buildAiCallCompletionUpdate({
    startedAt: input.callStartedAt,
    status: "cancelled",
    inputTokens: input.activeCall.input_tokens,
    outputTokens: input.activeCall.output_tokens,
    cacheReadInputTokens: input.activeCall.cache_read_input_tokens,
    cacheCreationInputTokens: input.activeCall.cache_creation_input_tokens,
    reasoningTokens: input.activeCall.reasoning_tokens,
    gatewayGenerationId: input.activeCall.gateway_generation_id,
    gatewayGenerationIds: input.activeCall.gateway_generation_ids,
    toolCalls,
    metadata: input.activeCall.metadata,
  });
  const cancelled = await finalizeAiCallAsCancelledIfActive(
    input.activeCall.id,
    update
  );
  if (!cancelled) {
    await recordUsageOnControlCallFinalizedElsewhere(
      input.activeCall.id,
      update
    );
    return;
  }
  await safeAppendAiCallEvent({
    aiCallId: input.activeCall.id,
    userId: input.userId,
    conversationId: input.scope.conversationId,
    repoId: input.scope.repoId,
    eventType: "cancelled",
    message: "Control run cancelled",
    payload: {
      tool_calls_count: toolCalls.length,
      mission_id: input.scope.missionId,
    },
  });
}

/**
 * Finalize a Control run that completed (success or error).
 */
export async function finalizeFinishedControlRun(input: {
  activeCall: ActiveControlCall;
  userId: string;
  scope: ControlChatRunScope;
  limitClaimId: string | null;
  callStartedAt: string;
  finishReason: string | null | undefined;
  terminalFailure?: string | null;
  totalUsage?: {
    inputTokens?: number | null;
    outputTokens?: number | null;
  } | null;
  providerMetadata?: ProviderMetadata;
  steps: Array<{
    toolCalls?: Array<{ toolName: string; input?: unknown }>;
    toolResults?: unknown[];
  }>;
}) {
  await releaseLimitClaimIfNeeded(input.userId, input.limitClaimId);

  const toolCalls = summarizeToolCalls(input.steps);
  const completion = getControlRunFinishState(
    input.finishReason,
    input.terminalFailure
  );
  const usage = captureUsage(
    input.totalUsage as LanguageModelUsage | undefined,
    input.providerMetadata
  );

  const update = buildAiCallCompletionUpdate({
    startedAt: input.callStartedAt,
    status: completion.status,
    inputTokens: usage.inputTokens ?? input.activeCall.input_tokens,
    outputTokens: usage.outputTokens ?? input.activeCall.output_tokens,
    cacheReadInputTokens:
      usage.cacheReadInputTokens ?? input.activeCall.cache_read_input_tokens,
    cacheCreationInputTokens:
      usage.cacheCreationInputTokens ??
      input.activeCall.cache_creation_input_tokens,
    reasoningTokens: usage.reasoningTokens ?? input.activeCall.reasoning_tokens,
    gatewayGenerationId:
      usage.generationId ?? input.activeCall.gateway_generation_id,
    gatewayGenerationIds: [
      ...new Set([
        ...(input.activeCall.gateway_generation_ids ?? []),
        ...usage.generationIds,
      ]),
    ],
    error: completion.error,
    toolCalls,
    metadata: input.activeCall.metadata,
  });
  const finished = await updateAiCallIfActive(input.activeCall.id, update);
  if (!finished) {
    await recordUsageOnControlCallFinalizedElsewhere(
      input.activeCall.id,
      update
    );
    return;
  }
  await safeAppendAiCallEvent({
    aiCallId: input.activeCall.id,
    userId: input.userId,
    conversationId: input.scope.conversationId,
    repoId: input.scope.repoId,
    eventType: completion.eventType,
    message: completion.message,
    payload: {
      finish_reason: input.finishReason,
      tool_calls_count: toolCalls.length,
      total_tokens:
        (input.totalUsage?.inputTokens ?? 0) +
        (input.totalUsage?.outputTokens ?? 0),
      error: completion.error,
      mission_id: input.scope.missionId,
    },
  });
}

/**
 * Persist a startup failure to the AI call record.
 */
export async function persistControlStartupFailure(input: {
  aiCall: ActiveControlCall | null;
  userId: string;
  scope: ControlChatRunScope;
  callStartedAt: string;
  limitClaimId: string | null;
  message: string;
}) {
  await releaseLimitClaimIfNeeded(input.userId, input.limitClaimId);

  if (!input.aiCall) return;

  try {
    await updateAiCallIfActive(
      input.aiCall.id,
      buildAiCallCompletionUpdate({
        startedAt: input.callStartedAt,
        status: "failed",
        error: input.message,
        metadata: input.aiCall.metadata,
      })
    );
  } catch (persistError) {
    console.error("[control/chat] failed to persist startup failure", {
      aiCallId: input.aiCall.id,
      persistError,
    });
  }

  await safeAppendAiCallEvent({
    aiCallId: input.aiCall.id,
    userId: input.userId,
    conversationId: input.scope.conversationId,
    repoId: input.scope.repoId,
    eventType: "failed",
    message: "Control run failed before streaming",
    payload: { error: input.message, mission_id: input.scope.missionId },
  });
}
