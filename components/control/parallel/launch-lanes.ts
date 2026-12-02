import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import type { LaneFailure } from "@/lib/control/parallel-runs";
import type { ControlSessionMode } from "@/lib/control/session-plan";
import type { MissionPermissions } from "@/lib/control/types";
import type { ControlComposerFile } from "../control-attachments";
import { buildControlChatBody } from "../control-chat-request";
import { createControlSession, readError } from "../session-create";

export type SiblingLaneInput = {
  lane: number;
  groupId: string;
  title: string;
  project: string;
  repoId: string | null;
  text: string;
  model: string | null;
  permissions: MissionPermissions;
  /** Lane 1's mode; a Plan lane saves it before its first turn. */
  mode: ControlSessionMode;
  files: ControlComposerFile[];
};

export type SiblingLaneResult =
  | { ok: true; sessionId: string }
  | ({ ok: false; sessionId: string | null } & LaneFailure);

function laneMessage(input: SiblingLaneInput) {
  return {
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
}

/**
 * Create one sibling lane and queue its first turn. The turn runs as a
 * durable background Control turn, so the lane works while the operator
 * stays in lane 1; opening the lane later shows its live transcript. A
 * failure keeps the HTTP status and server message for the toast and log.
 */
export async function launchSiblingLane(
  input: SiblingLaneInput
): Promise<SiblingLaneResult> {
  const created = await createControlSession({
    title: input.title,
    project: input.project,
    repoId: input.repoId,
    request: input.text,
    modelId: input.model,
    parallelGroupId: input.groupId,
    mode: input.mode,
  });
  if (!created.ok)
    return {
      ok: false,
      sessionId: null,
      lane: input.lane,
      stage: "create",
      status: created.status,
      error: created.error,
    };
  const { record } = created;
  let response: Response;
  try {
    response = await fetch("/api/control/chat", {
      method: "POST",
      headers: getActiveTeamRequestHeaders({
        "content-type": "application/json",
      }),
      body: JSON.stringify({
        id: record.id,
        trigger: "submit-message",
        messages: [laneMessage(input)],
        ...buildControlChatBody({
          model: input.model,
          scope: input.mode === "plan" ? "PLAN ONLY" : "IMPLEMENT",
          target: "mission",
          permissions: input.permissions,
          mode: input.mode,
          conversationId: record.id,
          missionId: record.id,
          missionTitle: record.title,
          repoId: input.repoId,
        }),
      }),
    });
  } catch {
    return {
      ok: false,
      sessionId: record.id,
      lane: input.lane,
      stage: "start",
      status: null,
      error: null,
    };
  }
  if (!response.ok)
    return {
      ok: false,
      sessionId: record.id,
      lane: input.lane,
      stage: "start",
      status: response.status,
      error: await readError(response),
    };
  // The queued turn reports itself on a short stream; nothing to read here.
  await response.body?.cancel().catch(() => undefined);
  return { ok: true, sessionId: record.id };
}
