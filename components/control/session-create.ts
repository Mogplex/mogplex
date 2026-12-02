import type { ControlSessionMode } from "@/lib/control/session-plan";
import type { ControlSessionRecord } from "@/lib/control/session-types";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";

type CreateSessionInput = {
  title: string;
  project?: string;
  repoId?: string | null;
  request?: string;
  modelId?: string | null;
  /** Links sibling lanes started together from one request. */
  parallelGroupId?: string;
  /** Plan creates the session in Plan mode; omitted means Build. */
  mode?: ControlSessionMode;
};

export type CreateSessionResult =
  | { ok: true; record: ControlSessionRecord }
  /** status is null when the request never got a response. */
  | { ok: false; status: number | null; error: string | null };

/** The `error` string of a JSON error response, if it has one. */
export async function readError(response: Response): Promise<string | null> {
  const body = (await response.json().catch(() => null)) as {
    error?: unknown;
  } | null;
  return typeof body?.error === "string" ? body.error : null;
}

/** Create a session and keep the failure's status and message. */
export async function createControlSession(
  input: CreateSessionInput
): Promise<CreateSessionResult> {
  let res: Response;
  try {
    res = await fetch("/api/control/sessions", {
      method: "POST",
      headers: getActiveTeamRequestHeaders({
        "content-type": "application/json",
      }),
      body: JSON.stringify({
        title: input.title.slice(0, 80) || "New session",
        project: input.project?.trim() || null,
        repo_id: input.repoId || null,
        model_id: input.modelId ?? null,
        request: input.request?.trim() || input.title,
        ...(input.parallelGroupId
          ? { parallel_group_id: input.parallelGroupId }
          : {}),
        ...(input.mode === "plan" ? { control_mode: "plan" } : {}),
      }),
    });
  } catch {
    return { ok: false, status: null, error: null };
  }
  if (!res.ok)
    return { ok: false, status: res.status, error: await readError(res) };
  return { ok: true, record: (await res.json()) as ControlSessionRecord };
}

export async function createControlSessionRecord(
  input: CreateSessionInput
): Promise<ControlSessionRecord | null> {
  const result = await createControlSession(input);
  return result.ok ? result.record : null;
}
