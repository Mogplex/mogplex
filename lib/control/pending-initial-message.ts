import type { ComposerSendOptions } from "@/components/control/composer";
import { isModelNotEnabledError } from "@/lib/models/model-not-enabled";
import {
  browserPendingAttachmentStore,
  type PendingAttachmentStore,
} from "./pending-message-attachments";

export const FIRST_MESSAGE_FAILURE = "Your first message was not sent";
export const INITIAL_MESSAGE_DEADLINE_MS = 10_000;
const STORAGE_PREFIX = "mogplex.control.pendingInitial.";
const ATTACHMENT_PREFIX = "mogplex-pending-attachment:";
export type PendingInitialMessage = {
  missionId: string;
  text: string;
  options: ComposerSendOptions;
  failed?: boolean;
  attachmentsMissing?: boolean;
  recovered?: boolean;
  recoveryUnavailable?: boolean;
  /** The server's readable rejection, when it turned the model away. */
  rejection?: string;
  queuedAt?: number;
};
export type PendingMessageStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

export async function savePendingInitialMessage(
  storage: PendingMessageStorage,
  pending: PendingInitialMessage,
  attachments: PendingAttachmentStore = browserPendingAttachmentStore
) {
  const files = await Promise.all(
    pending.options.files.map(async (file) => {
      if (!file.url.startsWith("data:")) return file;
      const key = `${pending.missionId}:${file.id}`;
      await attachments.put(key, file.url);
      return { ...file, url: `${ATTACHMENT_PREFIX}${key}` };
    })
  );
  storage.setItem(
    `${STORAGE_PREFIX}${pending.missionId}`,
    JSON.stringify({ ...pending, options: { ...pending.options, files } })
  );
}
export async function loadPendingInitialMessage(
  storage: PendingMessageStorage,
  missionId: string,
  attachments: PendingAttachmentStore = browserPendingAttachmentStore
): Promise<PendingInitialMessage | null> {
  const value = storage.getItem(`${STORAGE_PREFIX}${missionId}`);
  if (!value) return null;
  try {
    const pending = JSON.parse(value) as PendingInitialMessage;
    if (
      pending.missionId !== missionId ||
      typeof pending.text !== "string" ||
      !Array.isArray(pending.options?.files)
    )
      return null;
    const restoredFiles = await Promise.all(
      pending.options.files.map(async (file) => {
        if (!file.url.startsWith(ATTACHMENT_PREFIX)) return file;
        try {
          const url = await attachments.get(
            file.url.slice(ATTACHMENT_PREFIX.length)
          );
          return url ? { ...file, url } : null;
        } catch {
          return null;
        }
      })
    );
    const files = restoredFiles.filter((file) => file !== null);
    const attachmentsMissing = files.length !== restoredFiles.length;
    return {
      ...pending,
      ...(attachmentsMissing
        ? { failed: true, attachmentsMissing: true, recovered: !pending.failed }
        : {}),
      options: { ...pending.options, files },
    };
  } catch {
    return null;
  }
}
export async function removePendingInitialMessage(
  storage: PendingMessageStorage,
  missionId: string,
  attachments: PendingAttachmentStore = browserPendingAttachmentStore
) {
  const value = storage.getItem(`${STORAGE_PREFIX}${missionId}`);
  storage.removeItem(`${STORAGE_PREFIX}${missionId}`);
  if (!value) return;
  let stored: PendingInitialMessage;
  try {
    stored = JSON.parse(value) as PendingInitialMessage;
  } catch {
    return;
  }
  if (!Array.isArray(stored.options?.files)) return;
  await Promise.allSettled(
    stored.options.files
      .filter((file) => file.url.startsWith(ATTACHMENT_PREFIX))
      .map((file) =>
        attachments.remove(file.url.slice(ATTACHMENT_PREFIX.length))
      )
  );
}

/** One deadline for readiness, cancelled on readiness or lifecycle cleanup. */
export function createPendingInitialMessageDeadline(
  onFailure: () => void,
  queuedAt = Date.now()
) {
  const timer = setTimeout(
    onFailure,
    Math.max(0, queuedAt + INITIAL_MESSAGE_DEADLINE_MS - Date.now())
  );
  return {
    cancel: () => clearTimeout(timer),
  };
}

export type PendingUserTurn = {
  id: string;
  role: string;
  parts?: Array<{
    type: string;
    text?: string;
    url?: string;
    filename?: string;
    mediaType?: string;
  }>;
};
/** Replace only the matching unanswered optimistic draft, never a later turn. */
export function pendingInitialMessageRetryId(
  messages: PendingUserTurn[],
  pending: PendingInitialMessage
): string | undefined {
  const last = messages.at(-1);
  if (last?.role !== "user" || !last.parts) return undefined;
  const text = last.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
  const files = last.parts.filter((part) => part.type === "file");
  if (text !== pending.text || files.length !== pending.options.files.length)
    return undefined;
  return files.every((file, index) => {
    const draft = pending.options.files[index];
    return (
      file.url === draft.url &&
      file.mediaType === draft.mediaType &&
      file.filename === draft.filename
    );
  })
    ? last.id
    : undefined;
}

/** Assistant output after the newest matching turn proves the draft was delivered. */
export function pendingInitialMessageWasAnswered(
  messages: PendingUserTurn[],
  pending: PendingInitialMessage
): boolean {
  const index = messages.findLastIndex(
    (message) => pendingInitialMessageRetryId([message], pending) !== undefined
  );
  return (
    index !== -1 &&
    messages.slice(index + 1).some((message) => message.role === "assistant")
  );
}

/**
 * The draft after a send that did not go through. A model-not-enabled
 * rejection keeps the server's message, which names the model and the fix;
 * anything else (a dropped connection, a timeout, an unknown error) is a
 * generic failure.
 */
export function failPendingInitialMessage(
  pending: PendingInitialMessage,
  error?: unknown
): PendingInitialMessage {
  return {
    ...pending,
    failed: true,
    rejection: isModelNotEnabledError(error) ? error.message : undefined,
  };
}

/**
 * The rejection names the fix. A draft that exists only in this tab, or files
 * that could not be loaded, still need saying before the user goes to fix it.
 */
function rejectionError(pending: PendingInitialMessage, rejection: string) {
  if (pending.recoveryUnavailable)
    return `${rejection} We could not save this draft. Keep this tab open. Retry sends your text and files.`;
  if (pending.attachmentsMissing)
    return `${rejection} We could not load some files. Retry sends your saved text and available files.`;
  return rejection;
}

/** The banner text for the selected session's failed first message, if any. */
export function pendingInitialMessageError(
  pending: PendingInitialMessage | null,
  selectedMissionId: string
): string | null {
  if (pending?.missionId !== selectedMissionId || !pending.failed) return null;
  if (pending.rejection) return rejectionError(pending, pending.rejection);
  if (pending.recoveryUnavailable)
    return `${FIRST_MESSAGE_FAILURE}. We could not save this draft. Keep this tab open. Retry sends your text and files.`;
  if (pending.attachmentsMissing)
    return `${pending.recovered ? "We saved your first message" : FIRST_MESSAGE_FAILURE}. We could not load some files. Retry sends your saved text and available files.`;
  return pending.recovered
    ? "We saved your first message. Retry sends it again."
    : FIRST_MESSAGE_FAILURE;
}
