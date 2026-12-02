import { releaseLimitClaim } from "@/lib/request-limits";
import { resolveUserDefaultModelId } from "@/lib/models/default-model";
import type { GatewayCallContext } from "@/lib/models/gateway-provider-routing";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type {
  ControlChatRequestBody,
  ControlChatRunScope,
  ControlChatRunMetadata,
} from "./types";
import { listWorktrees } from "@/lib/worktrees/service";
import type { ParallelLanePosition } from "@/lib/control/parallel-runs";
import { loadParallelLanePosition } from "@/lib/control/parallel-runs-store";
import {
  isControlSessionMode,
  parseSessionPlan,
} from "@/lib/control/session-plan";
import type {
  ResourceDecisionSource,
  ResourceRejectionReason,
} from "@/lib/agents/orchestrator/resource-telemetry";

export {
  resolveControlPromptSandboxContext,
  resolveControlPromptSandboxes,
  resolveControlToolSandboxId,
  resolveSelectedControlSandboxId,
  type ControlPromptSandboxContext,
} from "./sandbox-context";

type ControlChatSessionContextRecord = {
  id: string;
  user_id: string;
  title: string;
  repo_id: string | null;
  model_id: string | null;
  external_run_id?: string | null;
  control_mode?: string | null;
  plan?: unknown;
};

type ControlChatRepoContextRecord = {
  id: string;
  full_name: string;
  owner: string | null;
  name: string | null;
  default_branch: string | null;
};

type ControlChatSessionContextDeps = {
  loadSession: (input: {
    conversationId: string;
    userId: string;
  }) => Promise<ControlChatSessionContextRecord | null>;
  loadRepo: (repoId: string) => Promise<ControlChatRepoContextRecord | null>;
  loadExternalRunStatus?: (
    userId: string,
    runId: string
  ) => Promise<string | null>;
};

const defaultControlChatSessionContextDeps: ControlChatSessionContextDeps = {
  async loadSession(input) {
    const { data, error } = await supabaseAdmin
      .from("control_sessions")
      .select(
        "id, user_id, title, repo_id, model_id, external_run_id, control_mode, plan"
      )
      .eq("id", input.conversationId)
      .eq("user_id", input.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
  async loadExternalRunStatus(userId, runId) {
    const { data, error } = await supabaseAdmin
      .from("external_agent_runs")
      .select("status")
      .eq("id", runId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Could not load the original run");
    return data?.status ?? null;
  },
  async loadRepo(repoId) {
    const { data, error } = await supabaseAdmin
      .from("repos")
      .select("id, full_name, owner, name, default_branch")
      .eq("id", repoId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
};

export class ControlChatSessionContextError extends Error {
  constructor(
    message: string,
    readonly status: 404 | 409 | 500,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "ControlChatSessionContextError";
  }
}

/** Replace client hints with the repository bound to the owned chat session. */
export async function resolveControlChatSessionContext(
  userId: string,
  body: ControlChatRequestBody,
  deps: ControlChatSessionContextDeps = defaultControlChatSessionContextDeps
): Promise<ControlChatRequestBody> {
  if (!body.conversationId) return { ...body, sessionPlan: null };

  let session: ControlChatSessionContextRecord | null;
  try {
    session = await deps.loadSession({
      conversationId: body.conversationId,
      userId,
    });
  } catch (error) {
    throw new ControlChatSessionContextError(
      "Could not load the Control session context.",
      500,
      { cause: error }
    );
  }
  if (session?.user_id !== userId) {
    throw new ControlChatSessionContextError("Control session not found.", 404);
  }
  if (session.external_run_id) {
    const status = await (
      deps.loadExternalRunStatus ??
      defaultControlChatSessionContextDeps.loadExternalRunStatus!
    )(userId, session.external_run_id);
    if (!status)
      throw new ControlChatSessionContextError("Original run not found.", 404);
    if (!["success", "failed", "cancelled"].includes(status))
      throw new ControlChatSessionContextError(
        "This run is still active. Send guidance or wait for it to finish.",
        409
      );
  }

  // The saved mode wins so a stale client cannot leave Plan mode by omission;
  // the plan is server-owned, never taken from the request.
  const missionContext = {
    missionId: session.id,
    missionTitle: session.title,
    model: session.model_id ?? body.model,
    ...(isControlSessionMode(session.control_mode)
      ? { mode: session.control_mode }
      : {}),
    sessionPlan: parseSessionPlan(session.plan),
  };
  if (!session.repo_id) {
    return {
      ...body,
      ...missionContext,
      repoId: null,
      repoFullName: null,
      repoOwner: null,
      repoName: null,
      repoBranch: null,
      repoBaseBranch: null,
    };
  }

  let repo: ControlChatRepoContextRecord | null;
  try {
    repo = await deps.loadRepo(session.repo_id);
  } catch (error) {
    throw new ControlChatSessionContextError(
      "Could not load the Control repository context.",
      500,
      { cause: error }
    );
  }
  if (repo?.id !== session.repo_id) {
    throw new ControlChatSessionContextError(
      "The Control session repository is no longer available.",
      404
    );
  }

  const [fallbackOwner, fallbackName] = repo.full_name.split("/");
  const baseBranch = repo.default_branch?.trim() || "main";
  return {
    ...body,
    ...missionContext,
    repoId: repo.id,
    repoFullName: repo.full_name,
    repoOwner: repo.owner?.trim() || fallbackOwner || null,
    repoName: repo.name?.trim() || fallbackName || null,
    repoBranch: baseBranch,
    repoBaseBranch: baseBranch,
  };
}

/**
 * Extract scope identifiers from the request body for event tracking.
 */
export function getControlChatRunScope(
  body: ControlChatRequestBody
): ControlChatRunScope {
  return {
    conversationId: body.conversationId || null,
    repoId: body.repoId || null,
    missionId: body.missionId || null,
  };
}

type ControlPromptWorktreeSession = {
  user_id: string;
  repo_id: string | null;
  orchestration_run_id: string | null;
  parallel_group_id?: string | null;
};

type ControlPromptWorktreeDeps = {
  loadSession: (input: {
    conversationId: string;
    userId: string;
  }) => Promise<ControlPromptWorktreeSession | null>;
  listWorktrees: typeof listWorktrees;
  loadParallelLane?: typeof loadParallelLanePosition;
  warn?: (message: string, context: Record<string, unknown>) => void;
};

const defaultControlPromptWorktreeDeps: ControlPromptWorktreeDeps = {
  async loadSession(input) {
    const { data, error } = await supabaseAdmin
      .from("control_sessions")
      .select("user_id, repo_id, orchestration_run_id, parallel_group_id")
      .eq("id", input.conversationId)
      .eq("user_id", input.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
  listWorktrees,
  loadParallelLane: loadParallelLanePosition,
  warn: (message, context) => console.warn(message, context),
};

export type ControlPromptWorktreeContext = {
  controlSessionId: string | null;
  orchestrationRunId: string | null;
  decisionSource: ResourceDecisionSource;
  rejectionReason: ResourceRejectionReason | null;
  worktrees: Array<{
    id: string;
    taskId: string;
    branch: string;
    status: string;
    sandboxId: string;
    checkoutPath: string;
    agentId?: string;
  }>;
  /** Set when the session is one of several parallel lanes. */
  parallelLane?: ParallelLanePosition | null;
};

function resolveWorktreeSession(
  session: ControlPromptWorktreeSession | null,
  userId: string,
  repoId: string
):
  | { ok: true; runId: string }
  | { ok: false; reason: ResourceRejectionReason } {
  if (!session) return { ok: false, reason: "session_not_found" };
  if (session.user_id !== userId || session.repo_id !== repoId) {
    return { ok: false, reason: "repo_mismatch" };
  }
  return session.orchestration_run_id
    ? { ok: true, runId: session.orchestration_run_id }
    : { ok: false, reason: "mission_not_linked" };
}

function nullable<T>(value: T | null | undefined): T | null {
  return value ?? null;
}

function presentPromptWorktree(
  worktree: Awaited<ReturnType<typeof listWorktrees>>[number]
) {
  return {
    id: worktree.id,
    taskId: worktree.task_id,
    branch: worktree.branch_name,
    status: worktree.status,
    sandboxId: worktree.sandbox_id,
    checkoutPath: worktree.checkout_path,
    ...(worktree.agent_id ? { agentId: worktree.agent_id } : {}),
  };
}

function worktreeRequestPreflight(body: ControlChatRequestBody) {
  if (!body.conversationId || !body.repoId) {
    return { rejectionReason: null };
  }
  if (body.missionId && body.missionId !== body.conversationId) {
    return { rejectionReason: "mission_mismatch" as const };
  }
  return null;
}

/** Load worktrees only through the owned Control session and its linked run. */
export async function resolveControlPromptWorktrees(
  userId: string,
  body: ControlChatRequestBody,
  deps: ControlPromptWorktreeDeps = defaultControlPromptWorktreeDeps
): Promise<ControlPromptWorktreeContext> {
  const empty = {
    controlSessionId: null,
    orchestrationRunId: null,
    decisionSource: "none" as const,
    rejectionReason: null,
    worktrees: [],
  };
  const warn = deps.warn ?? (() => {});
  const preflight = worktreeRequestPreflight(body);
  if (preflight) return { ...empty, ...preflight };
  const conversationId = body.conversationId!;
  const repoId = body.repoId!;
  try {
    const session = await deps.loadSession({
      conversationId,
      userId,
    });
    const sessionResolution = resolveWorktreeSession(session, userId, repoId);
    if (!sessionResolution.ok) {
      return { ...empty, rejectionReason: sessionResolution.reason };
    }
    const groupId = session?.parallel_group_id;
    const [worktrees, parallelLane] = await Promise.all([
      deps.listWorktrees({ userId, runId: sessionResolution.runId, repoId }),
      groupId && deps.loadParallelLane
        ? deps
            .loadParallelLane({ userId, sessionId: conversationId, groupId })
            .catch((error: unknown) => {
              warn("[control] parallel lane context unavailable", { error });
              return null;
            })
        : null,
    ]);
    return {
      ...(parallelLane ? { parallelLane } : {}),
      controlSessionId: conversationId,
      orchestrationRunId: sessionResolution.runId,
      decisionSource: "owned_control_session",
      rejectionReason: null,
      worktrees: worktrees
        .filter((worktree) => worktree.status !== "archived")
        .map(presentPromptWorktree),
    };
  } catch (error) {
    warn("[control] worktree prompt context unavailable", {
      conversationId,
      repoId,
      error,
    });
    return { ...empty, rejectionReason: "worktree_lookup_failed" };
  }
}

/**
 * Build metadata for observability from request body and team context.
 */
export function buildControlChatRunMetadata(
  body: ControlChatRequestBody,
  teamId: string | null,
  runtime: "request" | "background" = "request"
): ControlChatRunMetadata {
  return {
    surface: "control",
    control_runtime: runtime,
    sandbox_id: null,
    sandbox_hint_id: nullable(body.sandboxId),
    sandbox_runtime_id: null,
    sandbox_selection_source: null,
    sandbox_rejection_reason: null,
    repo: nullable(body.repoFullName),
    repo_owner: nullable(body.repoOwner),
    repo_name: nullable(body.repoName),
    repo_branch: nullable(body.repoBranch),
    team_id: teamId,
    mission_id: null,
    mission_hint_id: nullable(body.missionId),
    orchestration_run_id: null,
    scope: nullable(body.scope),
    target: nullable(body.target),
    permissions: nullable(body.permissions),
    mode: nullable(body.mode),
  };
}

/**
 * Resolve the model ID to use for this request.
 * Uses the requested model if provided, otherwise falls back to user's default.
 */
export async function resolveControlChatModelId(
  userId: string,
  requestedModel?: string | null
): Promise<string> {
  if (requestedModel) return requestedModel;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("default_model")
    .eq("id", userId)
    .single();
  return resolveUserDefaultModelId(userId, profile?.default_model, "control");
}

/**
 * Build gateway context for model routing with appropriate tags.
 */
export function buildControlGatewayContext(
  userId: string,
  body: ControlChatRequestBody
): GatewayCallContext {
  const tags = ["surface:control"];
  if (body.repoFullName) tags.push(`repo:${body.repoFullName}`);
  if (body.conversationId) tags.push(`conversation:${body.conversationId}`);
  if (body.missionId) tags.push(`mission:${body.missionId}`);

  return {
    userId,
    tags,
    caching: "auto",
  };
}

/**
 * Resolve GitHub access token for a repo if the user has access.
 */
export async function resolveGithubTokenForRepo(
  userId: string,
  repoId: string | null | undefined
): Promise<string | null> {
  if (!repoId) return null;

  try {
    const { getGithubAccessTokenForRepo } = await import("@/lib/github-access");
    const { data: repo } = await supabaseAdmin
      .from("repos")
      .select("user_id, github_installation_id")
      .eq("id", repoId)
      .eq("user_id", userId)
      .single();

    if (!repo) return null;
    return await getGithubAccessTokenForRepo(repo);
  } catch {
    return null;
  }
}

/**
 * Release a rate limit claim if one was acquired.
 */
export async function releaseLimitClaimIfNeeded(
  userId: string,
  limitClaimId: string | null
) {
  if (!limitClaimId) return;
  await releaseLimitClaim({
    userId,
    routeKey: "chat",
    claimId: limitClaimId,
  });
}
