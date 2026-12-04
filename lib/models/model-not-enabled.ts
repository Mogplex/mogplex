/**
 * The rejection an interactive surface (Control, web chat, the flow assistant)
 * returns when a request names a model the user has turned off in Models →
 * Catalog. Shared by the server gate and the composers that show it, so this
 * module must stay free of server-only imports.
 */
export const MODEL_NOT_ENABLED_CODE = "model_not_enabled";
export const MODEL_NOT_ENABLED_STATUS = 403;

/** Copy that names the fix; `modelId` null means no model is enabled at all. */
export function modelNotEnabledMessage(modelId: string | null) {
  return modelId
    ? `${modelId} is not enabled in your models. Enable it in Models → Catalog, or pick another model.`
    : "No models are enabled for your account. Enable one in Models → Catalog.";
}

export class ModelNotEnabledError extends Error {
  readonly code = MODEL_NOT_ENABLED_CODE;

  constructor(
    readonly modelId: string | null,
    message: string = modelNotEnabledMessage(modelId)
  ) {
    super(message);
    this.name = "ModelNotEnabledError";
  }
}

/**
 * Checked by name and code rather than `instanceof` alone, because chat SDK
 * state can hand the error back through a different module instance.
 */
export function isModelNotEnabledError(
  error: unknown
): error is ModelNotEnabledError {
  return (
    error instanceof Error &&
    error.name === "ModelNotEnabledError" &&
    (error as { code?: unknown }).code === MODEL_NOT_ENABLED_CODE
  );
}

/** The 403 body every interactive route returns for this rejection. */
export function modelNotEnabledResponse(error: ModelNotEnabledError) {
  return Response.json(
    { error: error.message, code: MODEL_NOT_ENABLED_CODE },
    { status: MODEL_NOT_ENABLED_STATUS }
  );
}

/**
 * For chat transports: turns a model-not-enabled response into a thrown
 * ModelNotEnabledError carrying the server's message, so the composer's error
 * UI can show readable copy instead of the raw response body. Any other
 * response passes through untouched.
 */
export async function throwIfModelNotEnabledResponse(response: Response) {
  if (response.status !== MODEL_NOT_ENABLED_STATUS) return;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  if (typeof body !== "object" || body === null) return;
  const { code, error } = body as { code?: unknown; error?: unknown };
  if (code !== MODEL_NOT_ENABLED_CODE) return;
  throw new ModelNotEnabledError(
    null,
    typeof error === "string" && error ? error : modelNotEnabledMessage(null)
  );
}
