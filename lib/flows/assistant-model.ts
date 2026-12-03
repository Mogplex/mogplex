import { resolveUserDefaultModelId } from "@/lib/models/default-model";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The model a flow assistant turn runs on: the one the user picked in the
 * composer, else the same default the Control composer starts with. Never a
 * fixed platform model. The id still goes through resolveUserLanguageModel,
 * which applies team policy and the user's key or Mogplex balance.
 */
export async function resolveFlowAssistantModelId(
  userId: string,
  requestedModel: string | null | undefined
): Promise<string> {
  if (requestedModel) return requestedModel;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("default_model")
    .eq("id", userId)
    .single();
  return resolveUserDefaultModelId(userId, profile?.default_model, "control");
}
