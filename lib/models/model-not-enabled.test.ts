import { describe, expect, it } from "vitest";
import {
  isModelNotEnabledError,
  ModelNotEnabledError,
  modelNotEnabledResponse,
  throwIfModelNotEnabledResponse,
} from "@/lib/models/model-not-enabled";

async function thrownBy(response: Response): Promise<unknown> {
  try {
    await throwIfModelNotEnabledResponse(response);
    return null;
  } catch (error) {
    return error;
  }
}

describe("model-not-enabled response contract", () => {
  it("should turn the server's 403 into an error carrying its readable message", async () => {
    const response = modelNotEnabledResponse(
      new ModelNotEnabledError("openai/gpt-5.2")
    );

    const error = await thrownBy(response);

    expect(isModelNotEnabledError(error)).toBe(true);
    expect((error as Error).message).toBe(
      "openai/gpt-5.2 is not enabled in your models. Enable it in Models → Catalog, or pick another model."
    );
    // The body stays readable for anything downstream of the transport.
    expect(await response.json()).toMatchObject({ code: "model_not_enabled" });
  });

  it("should pass other failures through untouched", async () => {
    const forbidden = Response.json(
      { error: "Model not allowed by your team." },
      { status: 403 }
    );
    const failed = Response.json(
      { error: "nope", code: "model_not_enabled" },
      { status: 500 }
    );
    const notJson = new Response("forbidden", { status: 403 });

    expect(await thrownBy(forbidden)).toBeNull();
    expect(await thrownBy(failed)).toBeNull();
    expect(await thrownBy(notJson)).toBeNull();
  });

  it("should not mistake an ordinary error for a model rejection", () => {
    expect(isModelNotEnabledError(new Error("model_not_enabled"))).toBe(false);
    expect(isModelNotEnabledError(new ModelNotEnabledError(null))).toBe(true);
  });
});
