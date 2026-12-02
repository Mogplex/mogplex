import { toolCompletionEvent } from "@/lib/agents/tool-execution-event";
import { sanitizeTelemetryValue } from "@/lib/ai-telemetry";
import {
  createChatModelStream,
  resolveChatModelId,
} from "@/lib/agents/run-chat";
import {
  loadOwnedAiCall,
  updateAiCallIfActive,
  safeAppendAiCallEvent,
  finalizeAiCallIfNotCancelled,
  finalizeAiCallAsCancelledIfActive,
  buildAiCallCompletionUpdate,
  recordUsageOnFinalizedAiCall,
} from "@/lib/interactive-runs";
import {
  captureUsage,
  mergeUsage,
  hasCapturedUsage,
  EMPTY_CAPTURED_USAGE,
} from "@/lib/observability/usage";
import { createSlackRunProgressReporter } from "@/lib/slack/run-progress-notify";
import { createRunGuidanceSession } from "@/lib/slack/run-guidance-session";
import { readSlackRunControlsMetadata } from "@/lib/slack/run-controls";
import { renderAgentInstructions } from "@/lib/agents/runtime/instructions";
import { resolveAgentRuntimeForUser } from "@/lib/agents/runtime/store";
import type { AgentRuntime } from "@/lib/agents/runtime/types";
import { observeSkillSelection } from "@/lib/decisions/skills";
import type { ConversationSkills } from "@/lib/skill-catalog/chat";
import {
  createRunProgressTool,
  SLACK_RUN_PROGRESS_INSTRUCTIONS,
} from "@/lib/slack/run-progress-tool";
import { createNativeRunControl } from "./native-run-control";
import { createNativeSandboxExecution } from "./native-sandbox-execution";
import { ensureNativeRunExecutionLease } from "./run-execution-lease";
import {
  loadNativeRunContext,
  buildNativeRunMessages,
} from "./native-run-context";
import type { ExternalAgentRunRow } from "./runs-types";
import type { SandboxRef } from "./run-execution-launch";

const defaultDeps = {
  ensureExecutionLease: ensureNativeRunExecutionLease,
  loadContext: loadNativeRunContext,
  buildMessages: buildNativeRunMessages,
  resolveModel: resolveChatModelId,
  createStream: createChatModelStream,
  createControl: createNativeRunControl,
  createSandboxExecution: createNativeSandboxExecution,
  createProgress: createSlackRunProgressReporter,
  createGuidance: createRunGuidanceSession,
  loadCall: loadOwnedAiCall,
  updateCall: updateAiCallIfActive,
  appendEvent: safeAppendAiCallEvent,
  finishCall: finalizeAiCallIfNotCancelled,
  cancelCall: finalizeAiCallAsCancelledIfActive,
  recordFinalizedUsage: recordUsageOnFinalizedAiCall,
  resolveAgent: resolveAgentRuntimeForUser,
  observeSkills: observeSkillSelection,
};

/**
 * Writes the worker's usage onto a call another path already finalized (run
 * API or cancel route: cancelled; zombie reaper: failed), so the cost
 * reconciler can price every step that completed. Best effort: a failed write
 * is logged and cannot turn the run's real outcome into a failure. The step
 * streaming at the moment of a cancel never reports its generation id, so its
 * partial spend stays unrecorded.
 * Only the usage columns are written: metadata, timing and error belong to the
 * path that finalized the call, so `metadata.gateway_generation_ids` may stay
 * absent. Cost reconciliation prices from the `gateway_generation_ids` column.
 * Returns true when a finalized call took the usage.
 */
async function recordUsageAfterSkippedFinalize(
  record: typeof recordUsageOnFinalizedAiCall,
  callId: string,
  update: ReturnType<typeof buildAiCallCompletionUpdate>,
  toolCount: number
) {
  try {
    const recorded = await record(callId, {
      input_tokens: update.input_tokens,
      output_tokens: update.output_tokens,
      cache_read_input_tokens: update.cache_read_input_tokens,
      cache_creation_input_tokens: update.cache_creation_input_tokens,
      reasoning_tokens: update.reasoning_tokens,
      gateway_generation_id: update.gateway_generation_id,
      gateway_generation_ids: update.gateway_generation_ids,
      tool_calls_count: toolCount,
    });
    return recorded !== null;
  } catch (error) {
    console.error("[native-run] failed to record usage on finalized call", {
      aiCallId: callId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * The native harness has no checkout-relative skill files to point at, so the
 * whole agent block, skills included, rides in the system prompt suffix.
 */
async function buildAgentSystemSuffix(
  run: ExternalAgentRunRow,
  resolveAgent: typeof resolveAgentRuntimeForUser
): Promise<{ suffix: string; runtime: AgentRuntime } | null> {
  if (!run.agent_id) return null;
  const runtime = await resolveAgent({
    agentId: run.agent_id,
    userId: run.user_id,
  });
  if (!runtime) throw new Error("Agent not found for this run");
  return { suffix: renderAgentInstructions(runtime, "inline").prompt, runtime };
}

/** Run Mogplex's shared agent core against the already-owned sandbox and ai_call. */
export async function runNativeMogplexAgent(
  run: ExternalAgentRunRow,
  sandbox: SandboxRef,
  overrides: Partial<typeof defaultDeps> = {}
): Promise<{ output: string }> {
  const deps = { ...defaultDeps, ...overrides };
  const call = await deps.loadCall(run.user_id, run.ai_call_id);
  if (call?.repo_id !== run.repo_id) throw new Error("Agent call not found");
  if (call.status !== "pending" && call.status !== "streaming")
    return { output: "" };
  let control: Awaited<ReturnType<typeof createNativeRunControl>> | undefined;
  let stream: Awaited<ReturnType<typeof createChatModelStream>> | undefined;
  const progress = deps.createProgress(run);
  // Owner guidance from Slack or the workspace enters between model steps.
  const guidance = deps.createGuidance(run);
  let skillCheck: Promise<void> | undefined;
  let usage = EMPTY_CAPTURED_USAGE;
  let output = "";
  let pendingText = "";
  let toolCount = 0;
  let usageOnFinalizedCall = false;
  const event = (
    data: Pick<
      Parameters<typeof safeAppendAiCallEvent>[0],
      "eventType" | "message" | "payload" | "toolName"
    >
  ) =>
    deps.appendEvent({
      aiCallId: call.id,
      userId: run.user_id,
      repoId: run.repo_id,
      conversationId: run.conversation_id,
      ...data,
    });
  // Bound telemetry writes by text size, not provider token/chunk count.
  // Tool boundaries and completion flush the remainder without a polling timer.
  const flushText = async () => {
    const text = pendingText;
    pendingText = "";
    if (text)
      await event({
        eventType: "log",
        message: text,
        payload: { kind: "assistant_delta" },
      });
  };
  const finish = async (
    status: "success" | "failed" | "cancelled",
    error: string | null
  ) => {
    await flushText();
    const update = buildAiCallCompletionUpdate({
      startedAt: call.started_at,
      status,
      error,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadInputTokens: usage.cacheReadInputTokens,
      cacheCreationInputTokens: usage.cacheCreationInputTokens,
      reasoningTokens: usage.reasoningTokens,
      gatewayGenerationId: usage.generationId,
      gatewayGenerationIds:
        usage.generationIds.length > 0 ? usage.generationIds : undefined,
      metadata: {
        ...call.metadata,
        harness_id: "mogplex",
        gateway_generation_ids: usage.generationIds,
      },
    });
    const updated =
      status === "cancelled"
        ? await deps.cancelCall(call.id, {
            ...update,
            tool_calls_count: toolCount,
          })
        : await deps.finishCall(call.id, {
            ...update,
            tool_calls_count: toolCount,
          });
    if (updated)
      await event({
        eventType: status === "success" ? "finished" : status,
        message: error ?? "Mogplex run finished",
      });
    // Another path may have finalized the call first, without this usage.
    if (!(updated || usageOnFinalizedCall) && hasCapturedUsage(usage))
      usageOnFinalizedCall = await recordUsageAfterSkippedFinalize(
        deps.recordFinalizedUsage,
        call.id,
        update,
        toolCount
      );
    return updated;
  };
  try {
    control = await deps.createControl(run.user_id, call.id);
    control.signal.throwIfAborted();
    const context = await deps.loadContext(run, sandbox);
    await deps.ensureExecutionLease(run, sandbox, context.teamId);
    const fromSlack = run.metadata.run_origin === "slack";
    const requestedModel =
      fromSlack && typeof run.metadata.slack_model_id === "string"
        ? run.metadata.slack_model_id
        : null;
    const resolvedModel = await deps.resolveModel(
      run.user_id,
      requestedModel,
      fromSlack ? "slack" : "chat"
    );
    const uiMessages = await deps.buildMessages(run);
    const agent = await buildAgentSystemSuffix(run, deps.resolveAgent);
    // Recorded beside the run and awaited in `finally`: it never delays the
    // first token, and a worker that exits with the run cannot drop it. It
    // starts once the stream knows the user's catalog, so one check covers
    // the agent's attached skills and the catalog together.
    const observeSkills = (catalog: ConversationSkills) => {
      if (!agent && catalog.available.length === 0) return;
      const earlier = skillCheck;
      const check = deps.observeSkills({
        agent: agent?.runtime ?? null,
        catalog: {
          skills: catalog.available,
          invokedIds: catalog.invoked.map((skill) => skill.id),
        },
        request: run.prompt,
        delivery: "inline",
        scope: {
          surface: "agent_run",
          userId: run.user_id,
          teamId: context.teamId,
          repoId: run.repo_id,
          aiCallId: call.id,
          conversationId: run.conversation_id,
        },
      });
      // Accumulate, so a stream that ever reports twice loses no check.
      skillCheck = Promise.all([earlier, check]).then(() => {});
    };
    const slackControls = readSlackRunControlsMetadata(run.metadata);
    const systemSuffix =
      [agent?.suffix, slackControls ? SLACK_RUN_PROGRESS_INSTRUCTIONS : null]
        .filter(Boolean)
        .join("\n\n") || null;
    control.signal.throwIfAborted();
    const active = await deps.updateCall(call.id, {
      model: resolvedModel,
      status: "streaming",
    });
    if (!active) {
      await finish("cancelled", null);
      return { output };
    }
    await event({
      eventType: "started",
      message: "Mogplex agent run started",
      payload: { harness_id: "mogplex", model: resolvedModel },
    });
    stream = await deps.createStream({
      systemSuffix,
      attachedSkillIds: agent?.runtime.skills.map((skill) => skill.id),
      onSkillsResolved: observeSkills,
      ...(slackControls
        ? {
            additionalTools: {
              report_progress: createRunProgressTool(async (update) => {
                await event({
                  eventType: "log",
                  message:
                    update.kind === "phase"
                      ? update.summary
                      : "Progress updated",
                  payload: { kind: "run_progress", progress: update },
                });
                await progress.report(update);
              }),
            },
          }
        : {}),
      context: {
        ...context,
        aiCallId: call.id,
        sandboxExecution: deps.createSandboxExecution(
          run.user_id,
          context.teamId
        ),
      },
      resolvedModel,
      uiMessages,
      prepareMessages: guidance?.prepare,
      abortSignal: control.signal,
      hooks: {
        async onStepEnd(step) {
          usage = mergeUsage(
            usage,
            captureUsage(step.usage, step.providerMetadata)
          );
          await guidance?.stepFinished(step.text);
        },
        async onToolExecutionStart({ toolCall }) {
          toolCount += 1;
          await flushText();
          await event({
            eventType: "tool_started",
            toolName: toolCall.toolName,
            message: `${toolCall.toolName} started`,
            payload: {
              toolCallId: toolCall.toolCallId,
              input: sanitizeTelemetryValue(toolCall.input),
            },
          });
          await progress.report({
            kind: "tool_started",
            toolName: toolCall.toolName,
            toolCallId: toolCall.toolCallId,
            input: toolCall.input,
          });
        },
        async onToolExecutionEnd(sdkEvent) {
          const {
            toolCall,
            success,
            output: toolOutput,
          } = toolCompletionEvent(sdkEvent);
          await event({
            eventType: "tool_finished",
            toolName: toolCall.toolName,
            message: `${toolCall.toolName} ${success ? "finished" : "failed"}`,
            payload: {
              toolCallId: toolCall.toolCallId,
              state: success ? "success" : "error",
              output: sanitizeTelemetryValue(toolOutput),
            },
          });
          await progress.report({
            kind: "tool_finished",
            toolName: toolCall.toolName,
            state: success ? "success" : "error",
            toolCallId: toolCall.toolCallId,
            output: toolOutput,
          });
        },
      },
    });
    // stream surfaces provider errors, unlike a text-only consumer.
    for await (const part of stream.result.stream) {
      control.signal.throwIfAborted();
      if (part.type === "error") throw part.error;
      if (part.type === "text-end")
        await progress.report({ kind: "assistant_text_end" });
      if (part.type === "text-delta") {
        output += part.text;
        pendingText += part.text;
        if (pendingText.length >= 2048) await flushText();
        await progress.report({ kind: "assistant_text", text: part.text });
      }
    }
    control.signal.throwIfAborted();
    const reason = await stream.result.finishReason;
    if (reason !== "stop") throw new Error(`Mogplex run stopped: ${reason}`);
    // Keep the final model response distinct from the interleaved progress
    // transcript so Slack can show a readable report, not an arbitrary log tail.
    if (readSlackRunControlsMetadata(run.metadata))
      await event({
        eventType: "log",
        message: await stream.result.text,
        payload: { kind: "assistant_final" },
      });
    const completed = await finish("success", null);
    // A cancel may win the database CAS after the last stream event.
    if (!completed) await finish("cancelled", null);
    return { output };
  } catch (error) {
    if (control?.isCancelled()) {
      await finish("cancelled", null);
      return { output };
    }
    await finish(
      "failed",
      error instanceof Error ? error.message : "Mogplex run failed"
    );
    throw error;
  } finally {
    const cleanupResults = await Promise.allSettled([
      skillCheck,
      stream?.cleanup(),
      control?.close(),
      progress.flush(),
    ]);
    for (const result of cleanupResults) {
      if (result.status === "rejected")
        console.warn("[native-run] cleanup failed", result.reason);
    }
  }
}
