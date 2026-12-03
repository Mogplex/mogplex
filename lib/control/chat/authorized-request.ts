import { parseJsonBody } from "@/lib/api/parse-json-body";
import {
  MISSION_PERMISSION_OPTIONS,
  type MissionPermissions,
} from "@/lib/control/types";
import { buildLimitResponse, enforceChatLimits } from "@/lib/request-limits";
import {
  ALLOWLIST_UNAVAILABLE_RETRY_AFTER_SECONDS,
  isModelAllowlistUnavailableError,
  readActiveTeamIdHeader,
} from "@/lib/team-capabilities";
import { resolveEnabledModelId } from "@/lib/models/enabled-model-gate";
import {
  isModelNotEnabledError,
  modelNotEnabledResponse,
} from "@/lib/models/model-not-enabled";
import { restoreControlApprovalContext } from "./approval-context";
import {
  ControlChatSessionContextError,
  getControlChatRunScope,
  resolveControlChatSessionContext,
  resolveControlChatModelId,
} from "./context";
import { persistControlStartupFailure } from "./lifecycle";
import { executeControlChatRequest } from "./execute";
import { queueControlTurn } from "@/lib/control/turn-dispatch";
import {
  ControlChatValidationError,
  validateControlChatMessages,
  readLatestControlUserText,
} from "./messages";
import {
  resolveInfrastructureDiagnosticScope,
  sanitizeAgentUserFacingError,
} from "@/lib/agents/user-facing-output";
import type { ControlChatRequestBody, ControlStartupFailure } from "./types";
import {
  CONTROL_TURN_RUNNING_MESSAGE,
  isControlTurnConflict,
} from "@/lib/control/turn-conflict";

/**
 * POST handler for the Control chat endpoint.
 * Drives the orchestrator agent via the Vercel AI SDK.
 */
export async function runAuthorizedControlChat(
  req: Request,
  userId: string,
  options: {
    onCompletion: (completion: Promise<void>) => void;
    background?: import("@/lib/control/background-context").ControlBackgroundExecution;
    /** Seam for tests; production uses the enabled-model gate. */
    resolveModelId?: typeof resolveEnabledModelId;
  }
) {
  const jsonBody = await parseJsonBody(req, { requireObject: true });
  if (!jsonBody.ok) return jsonBody.response;
  const rawBody = jsonBody.body as Omit<
    ControlChatRequestBody,
    "mode" | "permissions"
  > & {
    mode?: unknown;
    permissions?: unknown;
  };
  if (
    rawBody.mode !== undefined &&
    rawBody.mode !== null &&
    rawBody.mode !== "plan" &&
    rawBody.mode !== "run"
  ) {
    return Response.json(
      { error: "Invalid control chat mode." },
      { status: 400 }
    );
  }
  const permissions = rawBody.permissions;
  if (
    permissions !== undefined &&
    permissions !== null &&
    (typeof permissions !== "string" ||
      !MISSION_PERMISSION_OPTIONS.includes(permissions as MissionPermissions))
  ) {
    return Response.json(
      { error: "Invalid control permissions." },
      { status: 400 }
    );
  }
  const hintedBody: ControlChatRequestBody = {
    ...rawBody,
    mode: rawBody.mode ?? null,
    permissions: (permissions ?? null) as MissionPermissions | null,
  };
  let normalizedMessages;
  try {
    normalizedMessages = await validateControlChatMessages(hintedBody.messages);
  } catch (error) {
    if (error instanceof ControlChatValidationError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
  let body: ControlChatRequestBody;
  let continuesSavedTurn: boolean;
  try {
    const executionContext = await restoreControlApprovalContext(
      userId,
      hintedBody,
      normalizedMessages,
      readActiveTeamIdHeader(req)
    );
    body = await resolveControlChatSessionContext(userId, executionContext);
    continuesSavedTurn = executionContext !== hintedBody;
    if (executionContext !== hintedBody) body.model = executionContext.model;
    if (
      executionContext !== hintedBody &&
      body.repoId !== executionContext.repoId
    )
      throw new ControlChatSessionContextError(
        "The approval repository changed. Reload before continuing.",
        409
      );
    if (options.background) {
      const expected = options.background.expectedContext;
      if (
        body.repoId !== expected.repoId ||
        body.missionId !== expected.missionId ||
        body.model !== expected.model ||
        body.mode !== "run"
      )
        throw new ControlChatSessionContextError(
          "The mission context changed after the worker handoff. Continue from the current conversation.",
          404
        );
      await options.background.assertCurrent();
    }
  } catch (error) {
    const status =
      error instanceof ControlChatSessionContextError ? error.status : 500;
    const message =
      error instanceof ControlChatSessionContextError
        ? error.message
        : "Could not load the Control session context.";
    return Response.json({ error: message }, { status });
  }
  const latestUserText = readLatestControlUserText(normalizedMessages);
  const infrastructureDiagnosticScope =
    resolveInfrastructureDiagnosticScope(latestUserText);
  const scope = getControlChatRunScope(body);

  // Worker follow-ups and approvals continue a saved turn on the model it was
  // admitted with (read from server state, not the request), so only a new
  // request is held to the user's enabled models. For a saved session
  // `body.model` is its saved model, the one the composer shows. Checked
  // before the limit claim, so a rejected model never holds a chat slot.
  const newRequest = !options.background && !continuesSavedTurn;
  let resolvedModel: string;
  try {
    resolvedModel = newRequest
      ? await (options.resolveModelId ?? resolveEnabledModelId)(
          userId,
          body.model,
          "control"
        )
      : await resolveControlChatModelId(userId, body.model);
  } catch (error) {
    if (isModelNotEnabledError(error)) return modelNotEnabledResponse(error);
    if (!newRequest) throw error;
    console.error("[control] could not load model settings", error);
    return Response.json(
      { error: "Could not load your model settings. Try again." },
      { status: 500 }
    );
  }

  // Use same rate limiting as /api/chat
  const limitDecision = await enforceChatLimits({
    userId,
    repoId: scope.repoId,
    sandboxId: body.sandboxId ?? null,
  });
  if (!limitDecision.allowed) {
    return buildLimitResponse(limitDecision);
  }

  const limitClaimId = limitDecision.claimId ?? null;
  const callStartedAt = new Date().toISOString();

  try {
    const execute = options.background
      ? executeControlChatRequest
      : queueControlTurn;
    const result = await execute({
      req,
      userId,
      body,
      resolvedModel,
      limitClaimId,
      callStartedAt,
      infrastructureDiagnosticScope,
      latestUserText,
      background: options.background,
    });
    if (result.completion) options.onCompletion(result.completion);
    return result.response;
  } catch (error) {
    const internalMessage =
      error instanceof Error ? error.message : "Failed to start control run";
    const message = sanitizeAgentUserFacingError(internalMessage, {
      repoName: body.repoName,
    });
    const aiCall = (error as ControlStartupFailure | null)?.aiCall ?? null;

    await persistControlStartupFailure({
      aiCall,
      userId,
      scope,
      callStartedAt,
      limitClaimId,
      message: internalMessage,
    });

    if (isControlTurnConflict(error)) {
      return Response.json(
        { error: CONTROL_TURN_RUNNING_MESSAGE },
        { status: 409 }
      );
    }

    if (isModelAllowlistUnavailableError(error)) {
      return Response.json(
        { error: message },
        {
          status: 503,
          headers: {
            "Retry-After": String(ALLOWLIST_UNAVAILABLE_RETRY_AFTER_SECONDS),
          },
        }
      );
    }

    return Response.json({ error: message }, { status: 500 });
  }
}
