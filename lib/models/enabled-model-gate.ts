import type { UserEnabledModelSettings } from "@/lib/models/default-model";
import { enabledModelSettingsCache } from "@/lib/models/enabled-model-settings-cache";
import {
  isModelNotEnabledError,
  ModelNotEnabledError,
} from "@/lib/models/model-not-enabled";
import type { ModelSurface } from "@/lib/models/surface-defaults";

/**
 * The enabled-model gate for the interactive surfaces: Control chat, web chat,
 * and the flow assistant. Each picks a model per request in a composer that
 * only offers the user's enabled models, so the server holds the request to
 * the same list.
 *
 * Surfaces that pin a model by design (Slack, CLI inference, automation
 * nodes, PR review, the public API) do not call this and keep going straight
 * to resolveUserLanguageModel.
 *
 * It runs where the requested model id is turned into the id the turn runs on,
 * before any work starts, rather than inside resolveUserLanguageModel: the
 * resolver only sees the final id, so it cannot tell a request from a default,
 * and Control resolves its model in the background worker, after the HTTP
 * response is gone. Team capability and allowlist rules still apply later in
 * the resolver, to whichever id this returns.
 */

/**
 * - A requested model must be one of the user's enabled models. Otherwise the
 *   request is rejected with ModelNotEnabledError; it is never swapped for
 *   another model.
 * - With no requested model, the turn runs on the surface default, which
 *   loadUserEnabledModelSettings already picks from enabled models (see the
 *   fallback order there). When nothing is enabled there is no default and the
 *   request is rejected.
 */
export function selectEnabledModelId(
  requestedModel: string | null | undefined,
  settings: UserEnabledModelSettings
): string {
  const requested = requestedModel?.trim();
  if (requested) {
    if (!settings.enabledModelIds.has(requested)) {
      throw new ModelNotEnabledError(requested);
    }
    return requested;
  }
  if (!settings.defaultModelId) throw new ModelNotEnabledError(null);
  return settings.defaultModelId;
}

export type EnabledModelGateDeps = {
  /**
   * `fresh` asks for a read that skips any cached copy. A result with
   * `cached: false` was read for this request, so a rejection needs no
   * second read; anything else is confirmed on a fresh read first.
   */
  loadSettings: (
    userId: string,
    surface: ModelSurface,
    options?: { fresh?: boolean }
  ) => Promise<UserEnabledModelSettings & { cached?: boolean }>;
};

/** Production settings: a short per-user cache (enabled-model-settings-cache). */
const loadCachedSettings: EnabledModelGateDeps["loadSettings"] = (
  userId,
  surface,
  options
) =>
  options?.fresh
    ? enabledModelSettingsCache.refresh(userId, surface)
    : enabledModelSettingsCache.get(userId, surface);

export function createResolveEnabledModelId(
  overrides: Partial<EnabledModelGateDeps> = {}
) {
  const deps: EnabledModelGateDeps = {
    loadSettings: loadCachedSettings,
    ...overrides,
  };
  return async function resolveEnabledModelId(
    userId: string,
    requestedModel: string | null | undefined,
    surface: Extract<ModelSurface, "chat" | "control">
  ): Promise<string> {
    const settings = await deps.loadSettings(userId, surface);
    try {
      return selectEnabledModelId(requestedModel, settings);
    } catch (error) {
      if (!isModelNotEnabledError(error) || settings.cached === false)
        throw error;
      // A rejection is never decided on a cached copy: reread first, so a
      // model the user just turned on (perhaps through another instance) is
      // not refused.
      return selectEnabledModelId(
        requestedModel,
        await deps.loadSettings(userId, surface, { fresh: true })
      );
    }
  };
}

export type ResolveEnabledModelId = ReturnType<
  typeof createResolveEnabledModelId
>;

export const resolveEnabledModelId = createResolveEnabledModelId();
