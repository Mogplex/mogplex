import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import type { MissionPermissions } from "@/lib/control/types";
import type { ControlComposerFile } from "../control-attachments";
import { buildControlChatBody } from "../control-chat-request";
import { createControlSessionRecord } from "../session-create";

export type SiblingLaneInput = {
  groupId: string;
  title: string;
  project: string;
  repoId: string | null;
  text: string;
  model: string | null;
  permissions: MissionPermissions;
  files: ControlComposerFile[];
};

export type SiblingLaneResult =
  | { ok: true; sessionId: string }
  | { ok: false; stage: "create" | "start"; sessionId: string | null };

/**
 * Create one sibling lane and queue its first turn. The turn runs as a
 * durable background Control turn, so the lane works while the operator
 * stays in lane 1; opening the lane later shows its live transcript.
 */
export async function launchSiblingLane(
  input: SiblingLaneInput
): Promise<SiblingLaneResult> {
  const record = await createControlSessionRecord({
    title: input.title,
    project: input.project,
    repoId: input.repoId,
    request: input.text,
    modelId: input.model,
    parallelGroupId: input.groupId,
  }).catch(() => null);
  if (!record) return { ok: false, stage: "create", sessionId: null };
  const message = {
    id: crypto.randomUUID(),
    role: "user",
    parts: [
      ...input.files.map(({ mediaType, filename, url }) => ({
        type: "file",
        mediaType,
        filename,
        url,
      })),
      ...(input.text ? [{ type: "text", text: input.text }] : []),
    ],
  };
  const response = await fetch("/api/control/chat", {
    method: "POST",
    headers: getActiveTeamRequestHeaders({
      "content-type": "application/json",
    }),
    body: JSON.stringify({
      id: record.id,
      trigger: "submit-message",
      messages: [message],
      ...buildControlChatBody({
        model: input.model,
        scope: "IMPLEMENT",
        target: "mission",
        permissions: input.permissions,
        mode: "run",
        conversationId: record.id,
        missionId: record.id,
        missionTitle: record.title,
        repoId: input.repoId,
      }),
    }),
  }).catch(() => null);
  // The queued turn reports itself on a short stream; nothing to read here.
  await response?.body?.cancel().catch(() => undefined);
  return response?.ok
    ? { ok: true, sessionId: record.id }
    : { ok: false, stage: "start", sessionId: record.id };
}
