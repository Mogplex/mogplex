import { parseJsonBody } from "@/lib/api/parse-json-body";
import { NextResponse } from "next/server";
import { getGithubAccessTokenForRepo } from "@/lib/github-access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sandboxAccessDeniedResponse } from "@/lib/sandbox/access-denied-response";
import {
  getSandboxServiceCredentials,
  isSandboxAccessDeniedError,
} from "@/lib/sandbox/get-user-credentials";
import { readActiveTeamIdHeader } from "@/lib/team-capabilities";
import { getSandbox, listVercelSandboxes } from "@/lib/sandbox/client";
import { isSandboxLookupNotFoundError } from "@/lib/sandbox/sdk-adapter";
import {
  renewSandboxActivityLease,
  SANDBOX_AGENT_EXECUTION_LEASE_MS,
} from "@/lib/sandbox/activity-lease";
import { touchSandboxLastActive } from "@/lib/sandbox/records";
import {
  acquireSandboxExecLock,
  buildLimitResponse,
  buildSandboxExecConcurrencyDecision,
  enforceSandboxExecLimits,
  recordLimitDecision,
  releaseSandboxExecLock,
} from "@/lib/request-limits";
import { buildRuntimeSandboxEnv } from "@/lib/repo-settings";
import { resolveRepoSandboxEnv } from "@/lib/vercel/env-vars";
import { resolveSandboxAiAccess } from "@/lib/sandbox/ai-runtime";
import { resolveSandboxRecordContext } from "@/lib/sandbox/context";
import {
  createSandboxBillingOnResume,
  presentSandboxBillingAdmissionError,
} from "@/lib/billing/sandbox-usage";
import {
  buildSandboxRouteErrorResponse,
  loadOwnedSandboxRouteContext,
} from "@/lib/sandbox/route-context";
import { detectInteractiveInvocation } from "@/lib/sandbox/interactive-guard";
import { startExecStream } from "@/lib/sandbox/exec-stream";
import { executeSandboxCommand } from "@/lib/sandbox/exec-result";
import { syncTerminalRuntimeAuth } from "@/lib/sandbox/dev-tools";
import {
  resolveSandboxGitAuthor,
  sandboxGitAuthorEnv,
} from "@/lib/sandbox/git-author";
import { extractVercelApiErrorDetail } from "@/lib/sandbox/api-error";
import { resolveSandboxWorkingDirectory } from "@/lib/sandbox/working-directory";
import {
  escapeShell,
  immediateExecJson,
  parseStandaloneChangeDirectory,
} from "./_lib/shell-helpers";
import {
  BINARY_TO_HARNESS,
  commandMayNeedGithubAuth,
  ensureHarnessInstalled,
} from "./_lib/command-detection";
import type { ExecSandboxRecord, SandboxExecPostDeps } from "./_lib/types";

// Match the existing agent execution window instead of the 300s web default.
export const maxDuration = 1800;

const defaultSandboxExecPostDeps: SandboxExecPostDeps = {
  resolveSandboxGitAuthor,
  getSandboxServiceCredentials,
  async loadOwnedSandboxRecord(sandboxId, userId) {
    const { data } = await supabaseAdmin
      .from("sandboxes")
      .select(
        "sandbox_id, root_directory, billing_source, billing_team_id, billing_project_id, vercel_team_id, vercel_project_id, preview_url, repo:repos(root_directory, sandbox_env_vars, env_sync_mode, vercel_project_id, vercel_team_id, github_installation_id)"
      )
      .eq("id", sandboxId)
      .eq("user_id", userId)
      .single();

    return (data as ExecSandboxRecord | null) ?? null;
  },
  enforceSandboxExecLimits,
  acquireSandboxExecLock,
  recordLimitDecision,
  releaseSandboxExecLock,
  getSandbox,
  listVercelSandboxes,
  resolveSandboxAiAccess,
  getGithubAccessTokenForRepo,
  syncTerminalRuntimeAuth,
  touchSandboxLastActive,
  renewSandboxActivityLease,
  resolveRepoSandboxEnv,
};

async function providerSandboxNotFoundResponse({
  error,
  sandboxName,
  credentials,
  listSandboxes,
}: {
  error: unknown;
  sandboxName: string;
  credentials: Parameters<typeof listVercelSandboxes>[0];
  listSandboxes: typeof listVercelSandboxes;
}) {
  if (presentSandboxBillingAdmissionError(error)) throw error;
  if (!isSandboxLookupNotFoundError(error, sandboxName)) throw error;

  const matchingSandboxes = await listSandboxes(credentials, {
    namePrefix: sandboxName,
    limit: 1,
    sortBy: "name",
    sortOrder: "asc",
  });
  if (matchingSandboxes.some((sandbox) => sandbox.name === sandboxName)) {
    throw error;
  }

  return NextResponse.json(
    { error: "Sandbox not found", code: "sandbox_not_found" },
    { status: 404 }
  );
}

export function createSandboxExecPostHandler(
  overrides: Partial<SandboxExecPostDeps> = {}
) {
  const deps: SandboxExecPostDeps = {
    ...defaultSandboxExecPostDeps,
    ...overrides,
  };

  return async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
  ) {
    const { id } = await params;
    let creds: Awaited<ReturnType<typeof deps.getSandboxServiceCredentials>>;
    try {
      creds = await deps.getSandboxServiceCredentials(request, {
        allowInternal: true,
        teamId: readActiveTeamIdHeader(request),
        requireCapability: "tools.bash",
      });
    } catch (error) {
      if (isSandboxAccessDeniedError(error)) {
        return sandboxAccessDeniedResponse(error);
      }
      throw error;
    }
    if (!creds) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const jsonBody = await parseJsonBody(request, { requireObject: true });
    if (!jsonBody.ok) return jsonBody.response;
    const { command, args, cwd, captureFailures } = jsonBody.body;
    if (captureFailures !== undefined && typeof captureFailures !== "boolean")
      return NextResponse.json(
        { error: "Invalid captureFailures" },
        { status: 400 }
      );
    if (!command)
      return NextResponse.json({ error: "command required" }, { status: 400 });

    const sandboxData = await loadOwnedSandboxRouteContext<ExecSandboxRecord>(
      request,
      id,
      {
        select:
          "sandbox_id, root_directory, billing_source, billing_team_id, billing_project_id, vercel_team_id, vercel_project_id, preview_url, repo:repos(root_directory, sandbox_env_vars, env_sync_mode, vercel_project_id, vercel_team_id, github_installation_id)",
        includeAi: true,
        hydrateSandboxClient: false,
      },
      {
        getSandboxServiceCredentials: async () => creds,
        loadOwnedSandboxRecord: async (sandboxId, userId) =>
          deps.loadOwnedSandboxRecord(sandboxId, userId),
        getSandbox: deps.getSandbox,
        resolveSandboxRecordContext: (input) =>
          resolveSandboxRecordContext(input, {
            resolveSandboxAiAccess: deps.resolveSandboxAiAccess,
          }),
      }
    );
    if (!sandboxData.ok) {
      if (sandboxData.status === 404) {
        return NextResponse.json(
          { error: sandboxData.error, code: "sandbox_not_found" },
          { status: 404 }
        );
      }
      return buildSandboxRouteErrorResponse(sandboxData);
    }
    if (sandboxData.record.sandbox_id === "pending") {
      return NextResponse.json(
        { error: "Sandbox is not ready" },
        { status: 409 }
      );
    }

    const execLock = await deps.acquireSandboxExecLock(id);
    if (!execLock.acquired) {
      const concurrencyDecision = buildSandboxExecConcurrencyDecision();
      await deps.recordLimitDecision({
        userId: creds.userId,
        routeKey: "sandbox_exec",
        decision: concurrencyDecision,
        sandboxId: id,
        resourceId: id,
      });
      return buildLimitResponse(concurrencyDecision);
    }

    const execLockToken = execLock.token;
    let lockReleaseHandedOff = false;

    try {
      const limitDecision = await deps.enforceSandboxExecLimits({
        userId: creds.userId,
        sandboxId: id,
      });
      if (!limitDecision.allowed) {
        return buildLimitResponse(limitDecision);
      }

      const { context, repo } = sandboxData;
      if (!("ai" in context)) {
        return NextResponse.json(
          { error: "Sandbox AI context unavailable" },
          { status: 500 }
        );
      }

      let sandbox: Awaited<ReturnType<SandboxExecPostDeps["getSandbox"]>>;
      try {
        sandbox = await deps.getSandbox(
          sandboxData.record.sandbox_id,
          {
            vercelToken: context.credentials.vercelToken,
            vercelTeamId: context.credentials.vercelTeamId,
            vercelProjectId: context.credentials.vercelProjectId,
          },
          { onResume: createSandboxBillingOnResume(id) }
        );
      } catch (error) {
        return await providerSandboxNotFoundResponse({
          error,
          sandboxName: sandboxData.record.sandbox_id,
          credentials: {
            vercelToken: context.credentials.vercelToken,
            vercelTeamId: context.credentials.vercelTeamId,
            vercelProjectId: context.credentials.vercelProjectId,
          },
          listSandboxes: deps.listVercelSandboxes,
        });
      }
      await deps.renewSandboxActivityLease(
        sandbox,
        Date.now(),
        SANDBOX_AGENT_EXECUTION_LEASE_MS
      );

      const repoRootDirectory = sandboxData.rootDirectory;
      const envResolution = await deps.resolveRepoSandboxEnv({
        repo: repo ?? {},
        userId: creds.userId,
      });
      const envVars = buildRuntimeSandboxEnv(
        envResolution.envVars,
        envResolution.sync.mode,
        sandboxData.record.preview_url
      );

      // Shared bash history across terminal panes within the same sandbox
      if (!envVars.HISTFILE) envVars.HISTFILE = "/tmp/.mogplex_bash_history";

      // The provider resolves a relative cwd against `/` and rejects a missing
      // one with a 400, so always hand it an absolute path under the checkout.
      const commandCwd = resolveSandboxWorkingDirectory(
        typeof cwd === "string" ? cwd : undefined,
        repoRootDirectory
      );

      const trimmed = String(command).trim();
      const repoRecord = Array.isArray(sandboxData.record.repo)
        ? sandboxData.record.repo[0]
        : sandboxData.record.repo;
      if (
        commandMayNeedGithubAuth(trimmed) &&
        repoRecord?.github_installation_id
      ) {
        try {
          const githubToken = await deps.getGithubAccessTokenForRepo({
            user_id: creds.userId,
            github_installation_id: repoRecord.github_installation_id,
          });
          if (githubToken) {
            envVars.GITHUB_TOKEN = githubToken;
            envVars.GH_TOKEN = githubToken;
            const authSync = await deps.syncTerminalRuntimeAuth(sandbox, {
              githubToken,
            });
            if (!authSync.ok) {
              console.warn("[sandbox/exec] GitHub auth refresh failed", {
                sandboxId: id,
                error: authSync.error,
              });
            }
          }
        } catch (error) {
          console.warn("[sandbox/exec] GitHub token refresh failed", {
            sandboxId: id,
            error,
          });
        }
      }
      const harnessId = BINARY_TO_HARNESS[trimmed.split(/\s/)[0]];
      Object.assign(envVars, context.ai.terminalEnv);
      if (harnessId) {
        const harnessAiEnv = context.ai.buildHarnessEnv(harnessId);
        if (!harnessAiEnv.ok) {
          return NextResponse.json(
            { error: harnessAiEnv.error },
            { status: 401 }
          );
        }
        Object.assign(envVars, harnessAiEnv.env, {
          MOGPLEX_AI_BILLING_SOURCE: harnessAiEnv.aiBillingSource,
        });
      } else if (context.ai.aiBillingSource) {
        envVars.MOGPLEX_AI_BILLING_SOURCE = context.ai.aiBillingSource;
      }
      Object.assign(
        envVars,
        sandboxGitAuthorEnv(await deps.resolveSandboxGitAuthor(creds.userId))
      );
      const standaloneCd = parseStandaloneChangeDirectory(trimmed);
      if (standaloneCd) {
        const cdTarget = standaloneCd.target;
        const cdResult = await sandbox.runCommand({
          cmd: "sh",
          args: ["-lc", `cd '${escapeShell(cdTarget)}' && pwd`],
          cwd: commandCwd,
          env: envVars,
        });
        const [stdout, stderr] = await Promise.all([
          cdResult.stdout(),
          cdResult.stderr(),
        ]);

        if (cdResult.exitCode === 0) {
          const nextCwd = stdout.trim() || commandCwd;
          try {
            await deps.touchSandboxLastActive(id);
          } catch (error) {
            console.warn(
              "[sandbox/exec] failed to touch sandbox last_active_at",
              { sandboxId: id, error }
            );
          }

          return immediateExecJson({
            exitCode: 0,
            stdout: "",
            stderr: "",
            cwd: nextCwd,
          });
        }

        return immediateExecJson({
          exitCode: cdResult.exitCode,
          stdout,
          stderr,
          cwd: commandCwd,
        });
      }

      const interactive = detectInteractiveInvocation(trimmed);
      if (interactive) {
        return immediateExecJson({
          exitCode: 1,
          stdout: "",
          stderr: interactive.message,
          cwd: commandCwd,
        });
      }

      // Auto-install harness CLIs (claude, codex) on first use
      const installError = await ensureHarnessInstalled(sandbox, trimmed);
      if (installError) {
        return immediateExecJson({
          exitCode: 1,
          stdout: "",
          stderr: installError,
          cwd: commandCwd,
        });
      }

      const wantsStream = request.headers
        .get("accept")
        ?.includes("text/event-stream");

      if (wantsStream) {
        const sandboxId = id;
        const releaseLock = deps.releaseSandboxExecLock;
        const touchActive = deps.touchSandboxLastActive;
        const streamResponse = await startExecStream({
          sandbox,
          run: args
            ? { kind: "raw", cmd: trimmed, args }
            : { kind: "shell", command: trimmed, captureFailures },
          cwd: commandCwd,
          env: envVars,
          reportedCwd: commandCwd,
          onActivity: async () => {
            await deps.renewSandboxActivityLease(sandbox);
          },
          onComplete: async () => {
            try {
              await releaseLock(sandboxId, execLockToken);
            } catch (error) {
              console.warn("[sandbox/exec] failed to release exec lock", {
                sandboxId,
                error,
              });
            }
            try {
              await touchActive(sandboxId);
            } catch (error) {
              console.warn(
                "[sandbox/exec] failed to touch sandbox last_active_at",
                { sandboxId, error }
              );
            }
          },
        });
        // Only once the detached command exists does the stream own the lock.
        // If starting it threw (a rejected cwd, a stopped VM), `finally`
        // below must still release, or the sandbox stays locked for hours.
        lockReleaseHandedOff = true;
        return streamResponse;
      }

      const result = await executeSandboxCommand(sandbox, {
        command: trimmed,
        args,
        cwd: commandCwd,
        env: envVars,
        captureFailures,
        signal: request.signal,
        onStarted: deps.onCommandStarted
          ? (commandId) => deps.onCommandStarted!({ sandboxId: id, commandId })
          : undefined,
        onFinished: deps.onCommandFinished,
      });

      try {
        await deps.touchSandboxLastActive(id);
      } catch (error) {
        console.warn("[sandbox/exec] failed to touch sandbox last_active_at", {
          sandboxId: id,
          error,
        });
      }

      return immediateExecJson(result);
    } catch (err) {
      const billingError = presentSandboxBillingAdmissionError(err);
      const baseMessage =
        err instanceof Error ? err.message : "Execution failed";
      // Surface the provider's envelope ("chdir apps: no such file or
      // directory") instead of the bare "Status code 400 is not ok".
      const detail = extractVercelApiErrorDetail(err);
      const message =
        billingError?.message ??
        (detail && !baseMessage.includes(detail)
          ? `${baseMessage}: ${detail}`
          : baseMessage);
      return NextResponse.json(
        { error: message },
        { status: billingError?.status ?? 500 }
      );
    } finally {
      if (!lockReleaseHandedOff) {
        try {
          await deps.releaseSandboxExecLock(id, execLockToken);
        } catch (error) {
          console.warn("[sandbox/exec] failed to release exec lock", {
            sandboxId: id,
            error,
          });
        }
      }
    }
  };
}
