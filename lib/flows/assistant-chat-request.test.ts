import { describe, expect, it } from "vitest";
import { ATTACHMENT_LIMITS } from "@/lib/attachments/policy";
import {
  readFlowAssistantModelField,
  validateFlowAssistantAttachments,
} from "./assistant-chat-request";

type Part = Record<string, unknown>;

function message(role: "user" | "assistant", parts: Part[]) {
  return { id: `${role}-${parts.length}`, role, parts };
}

function filePart(content: string, mediaType = "text/plain"): Part {
  return {
    type: "file",
    mediaType,
    filename: "notes.txt",
    url: `data:${mediaType};base64,${Buffer.from(content).toString("base64")}`,
  };
}

describe("readFlowAssistantModelField", () => {
  it("should return null when the request names no model", () => {
    expect(readFlowAssistantModelField({})).toEqual({ ok: true, value: null });
    expect(readFlowAssistantModelField({ model: null })).toEqual({
      ok: true,
      value: null,
    });
  });

  it("should return the trimmed model id the user picked", () => {
    expect(readFlowAssistantModelField({ model: " openai/gpt-5.2 " })).toEqual({
      ok: true,
      value: "openai/gpt-5.2",
    });
  });

  it.each([[""], ["   "], [42], [{ id: "openai/gpt-5.2" }]])(
    "should reject %j instead of substituting a model",
    (model) => {
      expect(readFlowAssistantModelField({ model })).toEqual({
        ok: false,
        error: "model must be a model id",
      });
    }
  );
});

describe("validateFlowAssistantAttachments", () => {
  it("should accept user file parts within the shared attachment policy", () => {
    const result = validateFlowAssistantAttachments([
      message("user", [{ type: "text", text: "Use this" }, filePart("hi")]),
      message("assistant", [{ type: "text", text: "ok" }]),
      message("user", [filePart("png-bytes", "image/png")]),
    ]);
    expect(result).toEqual({ ok: true, value: { count: 2 } });
  });

  it("should reject a file that is not uploaded as a data URL", () => {
    const result = validateFlowAssistantAttachments([
      message("user", [
        { type: "file", mediaType: "image/png", url: "https://x.test/a.png" },
      ]),
    ]);
    expect(result).toEqual({
      ok: false,
      error: "Attachments must be uploaded as files.",
    });
  });

  it("should reject a data URL whose media type does not match the part", () => {
    const part = { ...filePart("hi"), mediaType: "image/png" };
    expect(validateFlowAssistantAttachments([message("user", [part])])).toEqual(
      { ok: false, error: "Invalid attachment." }
    );
  });

  it("should reject a file larger than the per-file limit", () => {
    const big = "a".repeat(ATTACHMENT_LIMITS.maxFileBytes + 1);
    expect(
      validateFlowAssistantAttachments([message("user", [filePart(big)])])
    ).toEqual({ ok: false, error: "Each attachment must be 4 MB or smaller." });
  });

  it("should count files across the whole conversation", () => {
    const parts = Array.from({ length: ATTACHMENT_LIMITS.maxFiles + 1 }, () =>
      filePart("hi")
    );
    expect(
      validateFlowAssistantAttachments([
        message("user", parts.slice(0, 3)),
        message("user", parts.slice(3)),
      ])
    ).toEqual({
      ok: false,
      error: `Attach up to ${ATTACHMENT_LIMITS.maxFiles} files.`,
    });
  });

  it("should reject files on assistant messages", () => {
    expect(
      validateFlowAssistantAttachments([message("assistant", [filePart("hi")])])
    ).toEqual({ ok: false, error: "Only your messages can carry files." });
  });
});
