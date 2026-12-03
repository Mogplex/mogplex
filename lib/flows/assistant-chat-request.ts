import {
  chargeAttachmentBudget,
  readAttachmentDataUrlByteLength,
} from "@/lib/attachments/data-url";
import { ATTACHMENT_LIMITS } from "@/lib/attachments/policy";

export type FlowAssistantFieldResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The model the user picked in the composer. Absent means "use my default";
 * anything present must be a model id, never silently replaced.
 */
export function readFlowAssistantModelField(
  body: Record<string, unknown>
): FlowAssistantFieldResult<string | null> {
  const model = body.model;
  if (model === undefined || model === null) return { ok: true, value: null };
  if (typeof model !== "string" || !model.trim()) {
    return { ok: false, error: "model must be a model id" };
  }
  return { ok: true, value: model.trim() };
}

const MAX_FILE_MB = ATTACHMENT_LIMITS.maxFileBytes / (1024 * 1024);

/**
 * Checks the file parts in a conversation against the attachment policy the
 * Control and chat routes already enforce: data URLs only, each within the
 * per-file size, and the whole conversation within the count and total.
 */
export function validateFlowAssistantAttachments(
  messages: unknown[]
): FlowAssistantFieldResult<{ count: number }> {
  const budget = { count: 0, bytes: 0 };
  for (const message of messages) {
    if (!isRecord(message) || !Array.isArray(message.parts)) continue;
    for (const part of message.parts) {
      if (!isRecord(part) || part.type !== "file") continue;
      if (message.role !== "user") {
        return { ok: false, error: "Only your messages can carry files." };
      }
      const { url, mediaType } = part;
      if (typeof url !== "string" || typeof mediaType !== "string") {
        return { ok: false, error: "Invalid attachment." };
      }
      if (!url.toLowerCase().startsWith("data:")) {
        return { ok: false, error: "Attachments must be uploaded as files." };
      }
      const parsed = readAttachmentDataUrlByteLength(url, mediaType);
      if (!parsed.ok) {
        return {
          ok: false,
          error:
            parsed.reason === "invalid"
              ? "Invalid attachment."
              : `Each attachment must be ${MAX_FILE_MB} MB or smaller.`,
        };
      }
      const charged = chargeAttachmentBudget(budget, parsed.byteLength);
      if (!charged.ok) {
        return {
          ok: false,
          error:
            charged.reason === "count"
              ? `Attach up to ${ATTACHMENT_LIMITS.maxFiles} files.`
              : "Attachments exceed the total size limit.",
        };
      }
    }
  }
  return { ok: true, value: { count: budget.count } };
}
