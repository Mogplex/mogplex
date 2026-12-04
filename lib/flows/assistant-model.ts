import { resolveEnabledModelId } from "@/lib/models/enabled-model-gate";

/**
 * The model a flow assistant turn runs on: the one the user picked in the
 * composer, which must be one of their enabled models (ModelNotEnabledError
 * otherwise), else the same enabled default the Control composer starts with.
 * Never a fixed platform model. The id still goes through
 * resolveUserLanguageModel, which applies team policy and the user's key or
 * Mogplex balance.
 */
export async function resolveFlowAssistantModelId(
  userId: string,
  requestedModel: string | null | undefined
): Promise<string> {
  return resolveEnabledModelId(userId, requestedModel, "control");
}
