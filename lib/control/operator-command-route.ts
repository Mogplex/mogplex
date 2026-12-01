import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { getBlockedAgentShellCommand } from "@/lib/agents/tools/shell-command-guard";
import type { DecisionScope } from "@/lib/decisions/types";
import { readActiveTeamIdHeader } from "@/lib/team-capabilities";
import { isUuid } from "@/lib/uuid";
import {
  buildOperatorCommandMessage,
  OPERATOR_COMMAND_KINDS,
  type OperatorCommandRecord,
} from "./operator-commands";
import {
  buildOperatorCheckProbeCommand,
  resolveOperatorChecks,
} from "./operator-command-plan";
import {
  immediateOperatorCommandRecord,
  observeOperatorCommandStream,
  type OperatorCommandRun,
} from "./operator-command-stream";
import {
  createOperatorCommandStore,
  type OperatorCommandStore,
} from "./operator-command-store";

export const OPERATOR_COMMAND_CONFIRMATION =
  "This command looks like it could irreversibly change a remote system, for example a force push, a remote deletion, or dropping data. Confirm to run it anyway.";
const RUN_FAILED = "Could not run the command in the sandbox. Try again.";
const SESSION_NOT_FOUND = "Session not found.";

type ExecBody = { command: string };
export type OperatorCommandDeps = {
  requireUserId: () => Promise<string | Response>;
  store: Pick<OperatorCommandStore, "loadSession" | "save">;
  /** The sandbox exec route without the agent's one-command lease. */
  exec: (request: Request, sandboxId: string) => Promise<Response>;
  isRiskyCommand: (command: string, scope: DecisionScope) => Promise<boolean>;
  waitUntil: (work: Promise<unknown>) => void;
  now: () => number;
};

let operatorExec:
  | ((
      request: Request,
      context: { params: Promise<{ id: string }> }
    ) => Promise<Response>)
  | undefined;

/**
 * Operator commands run beside the agent, like the interactive terminal, so
 * they do not take the lease the agent's own commands queue on. Holding it
 * would make the agent's next command fail while a long test run finishes.
 */
async function execWithoutAgentLease(request: Request, sandboxId: string) {
  if (!operatorExec) {
    const { createSandboxExecPostHandler } =
      await import("@/lib/sandbox/exec/route");
    operatorExec = createSandboxExecPostHandler({
      acquireSandboxExecLock: async () => ({
        acquired: true as const,
        token: "operator-command",
      }),
      releaseSandboxExecLock: async () => {},
    });
  }
  return operatorExec(request, { params: Promise.resolve({ id: sandboxId }) });
}

const defaultDeps: OperatorCommandDeps = {
  requireUserId,
  store: createOperatorCommandStore(),
  exec: execWithoutAgentLease,
  isRiskyCommand: async (command, scope) => {
    const { isRemoteDestructiveCommand } =
      await import("@/lib/decisions/shell");
    return isRemoteDestructiveCommand(command, scope);
  },
  waitUntil: (work) => after(work),
  now: () => Date.now(),
};

function execRequest(
  request: Request,
  sandboxId: string,
  body: ExecBody,
  stream: boolean
) {
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  headers.set("accept", stream ? "text/event-stream" : "application/json");
  return new Request(new URL(`/api/sandbox/${sandboxId}/exec`, request.url), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

/** Our own 4xx answers (missing or stopped sandbox) are safe to show; a 5xx
 * may carry provider detail, so the operator sees a generic failure. */
async function execFailure(response: Response) {
  if (response.status >= 500)
    return NextResponse.json({ error: RUN_FAILED }, { status: 502 });
  const body = (await response.json().catch(() => null)) as {
    error?: unknown;
    code?: unknown;
  } | null;
  return NextResponse.json(
    {
      error: typeof body?.error === "string" ? body.error : RUN_FAILED,
      ...(typeof body?.code === "string" ? { code: body.code } : {}),
    },
    { status: response.status }
  );
}

const isEventStream = (response: Response) =>
  response.headers.get("content-type")?.includes("text/event-stream") ?? false;

const postSchema = z.object({
  sessionId: z.string().refine(isUuid),
  sandboxId: z.string().refine(isUuid),
  commandId: z.string().refine(isUuid),
  kind: z.enum(OPERATOR_COMMAND_KINDS),
  command: z.string().trim().min(1).max(4000),
  confirmed: z.boolean().optional(),
});

export function createOperatorCommandPostHandler(
  overrides: Partial<OperatorCommandDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };
  return async function POST(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;
    const parsed = postSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return NextResponse.json({ error: "Invalid command." }, { status: 400 });
    const input = parsed.data;
    const session = await deps.store.loadSession(userId, input.sessionId);
    if (!session)
      return NextResponse.json({ error: SESSION_NOT_FOUND }, { status: 404 });

    const blocked = getBlockedAgentShellCommand(input.command);
    if (blocked)
      return NextResponse.json(
        { error: blocked.error, code: blocked.reason },
        { status: 422 }
      );
    if (!input.confirmed) {
      const risky = await deps.isRiskyCommand(input.command, {
        surface: "control",
        userId,
        teamId: readActiveTeamIdHeader(request),
        repoId: session.repoId,
        conversationId: session.id,
        aiCallId: null,
      });
      if (risky)
        return NextResponse.json(
          {
            error: OPERATOR_COMMAND_CONFIRMATION,
            code: "confirmation_required",
          },
          { status: 409 }
        );
    }

    const run: OperatorCommandRun = {
      id: input.commandId,
      kind: input.kind,
      command: input.command,
      sandboxId: input.sandboxId,
      startedAt: deps.now(),
    };
    const persist = async (record: OperatorCommandRecord) => {
      try {
        await deps.store.save(
          userId,
          session.id,
          buildOperatorCommandMessage(record)
        );
      } catch (error) {
        console.warn("[control/commands] could not save command result", {
          sessionId: session.id,
          error,
        });
      }
    };

    let response: Response;
    try {
      response = await deps.exec(
        execRequest(request, input.sandboxId, { command: input.command }, true),
        input.sandboxId
      );
    } catch (error) {
      console.warn("[control/commands] exec failed", { error });
      return NextResponse.json({ error: RUN_FAILED }, { status: 502 });
    }
    if (isEventStream(response) && response.body) {
      const [client, observer] = response.body.tee();
      deps.waitUntil(
        observeOperatorCommandStream(observer, run, deps.now).then(persist)
      );
      return new Response(client, {
        status: response.status,
        headers: response.headers,
      });
    }
    if (!response.ok) return execFailure(response);
    const result = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!result)
      return NextResponse.json({ error: RUN_FAILED }, { status: 502 });
    await persist(immediateOperatorCommandRecord(run, result, deps.now()));
    return NextResponse.json(result);
  };
}

export function createOperatorCheckPlanGetHandler(
  overrides: Partial<OperatorCommandDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };
  return async function GET(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;
    const params = new URL(request.url).searchParams;
    const sessionId = params.get("sessionId") ?? "";
    const sandboxId = params.get("sandboxId") ?? "";
    if (!isUuid(sessionId) || !isUuid(sandboxId))
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    if (!(await deps.store.loadSession(userId, sessionId)))
      return NextResponse.json({ error: SESSION_NOT_FOUND }, { status: 404 });
    let response: Response;
    try {
      response = await deps.exec(
        execRequest(
          request,
          sandboxId,
          { command: buildOperatorCheckProbeCommand() },
          false
        ),
        sandboxId
      );
    } catch (error) {
      console.warn("[control/commands] check lookup failed", { error });
      return NextResponse.json({ error: RUN_FAILED }, { status: 502 });
    }
    if (!response.ok) return execFailure(response);
    const result = (await response.json().catch(() => null)) as {
      exitCode?: unknown;
      stdout?: unknown;
    } | null;
    return NextResponse.json({
      checks: resolveOperatorChecks({
        exitCode: typeof result?.exitCode === "number" ? result.exitCode : null,
        stdout: typeof result?.stdout === "string" ? result.stdout : "",
      }),
    });
  };
}
