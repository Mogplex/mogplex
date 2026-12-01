"use client";

import { useCallback, useRef, useState } from "react";
import type { CheckKind } from "@/lib/agents/orchestrator/checks/plan";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import type { OperatorCheck } from "@/lib/control/operator-command-plan";
import type { OperatorCommandKind } from "@/lib/control/operator-commands";
import { readTerminalExecImmediateResponse } from "@/lib/sandbox/terminal-exec-response";
import { consumeTerminalExecStream } from "@/lib/sandbox/terminal-exec-stream";
import type { SandboxRecord } from "@/lib/types";
import { useOperatorCommandsStore } from "./use-operator-commands";

export type DirectCommandsTarget = {
  /** The persisted Control session the results are recorded on. */
  sessionId: string | null;
  sandbox: SandboxRecord | null;
  /** Show the drawer's Commands tab. */
  openCommands: () => void;
};

export type PendingConfirmation = {
  kind: OperatorCommandKind;
  command: string;
  message: string;
};

type ChecksState =
  | { status: "loading" }
  | { status: "ready"; checks: OperatorCheck[] }
  | { status: "error"; error: string };

export const NO_SANDBOX_REASON = "Start a sandbox to run commands";
const LOADING_REASON = "Looking up the project's scripts…";
const RUN_FAILED = "Could not run the command in the sandbox.";

async function readError(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    error?: unknown;
    code?: unknown;
  } | null;
  return {
    error: typeof body?.error === "string" ? body.error : RUN_FAILED,
    code: typeof body?.code === "string" ? body.code : undefined,
  };
}

/**
 * Header checks and custom commands that run directly in the session's
 * sandbox, beside the agent. Output streams into the drawer's Commands tab;
 * the server records the result for the timeline and the agent's next turn.
 */
export function useDirectCommands({
  sessionId,
  sandbox,
  openCommands,
}: DirectCommandsTarget) {
  const sandboxId =
    sandbox?.runtime_summary.status === "running" ? sandbox.id : null;
  const [checksBySandbox, setChecksBySandbox] = useState<
    Record<string, ChecksState>
  >({});
  const checks = sandboxId ? checksBySandbox[sandboxId] : undefined;
  // The load guard reads this ref, so loadChecks keeps one identity across
  // loading, ready and error, and a second open during a load is a no-op.
  const checksRef = useRef<Record<string, ChecksState>>({});
  const setChecks = useCallback((id: string, state: ChecksState) => {
    checksRef.current = { ...checksRef.current, [id]: state };
    setChecksBySandbox(checksRef.current);
  }, []);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(
    null
  );
  const disabledReason = sessionId
    ? sandboxId
      ? undefined
      : NO_SANDBOX_REASON
    : "Select a session first";

  /** Resolve the project's check commands when the menu opens, once per sandbox. */
  const loadChecks = useCallback(async () => {
    if (!sessionId || !sandboxId) return;
    const current = checksRef.current[sandboxId];
    if (current && current.status !== "error") return;
    setChecks(sandboxId, { status: "loading" });
    try {
      const response = await fetch(
        `/api/control/commands?sessionId=${encodeURIComponent(sessionId)}&sandboxId=${encodeURIComponent(sandboxId)}`,
        { headers: getActiveTeamRequestHeaders(), cache: "no-store" }
      );
      if (!response.ok) {
        const { error } = await readError(response);
        setChecks(sandboxId, { status: "error", error });
        return;
      }
      const body = (await response.json()) as { checks: OperatorCheck[] };
      setChecks(sandboxId, { status: "ready", checks: body.checks });
    } catch {
      setChecks(sandboxId, {
        status: "error",
        error: "Could not read the project's scripts",
      });
    }
  }, [sandboxId, sessionId, setChecks]);

  const checkFor = useCallback(
    (kind: CheckKind): { command: string | null; reason?: string } => {
      if (disabledReason) return { command: null, reason: disabledReason };
      if (!checks || checks.status === "loading")
        return { command: null, reason: LOADING_REASON };
      if (checks.status === "error")
        return { command: null, reason: checks.error };
      const check = checks.checks.find((entry) => entry.kind === kind);
      return check?.command
        ? { command: check.command }
        : { command: null, reason: check?.reason };
    },
    [checks, disabledReason]
  );

  const run = useCallback(
    async (kind: OperatorCommandKind, command: string, confirmed = false) => {
      if (!sessionId || !sandboxId) return;
      const store = useOperatorCommandsStore.getState();
      const id = crypto.randomUUID();
      store.start(sessionId, { id, kind, command, startedAt: Date.now() });
      openCommands();
      const finish = (
        exitCode: number | null,
        error?: string,
        started = true
      ) =>
        store.finish(sessionId, id, {
          exitCode,
          error,
          finishedAt: Date.now(),
          started,
        });
      try {
        const response = await fetch("/api/control/commands", {
          method: "POST",
          headers: getActiveTeamRequestHeaders({
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          }),
          body: JSON.stringify({
            sessionId,
            sandboxId,
            commandId: id,
            kind,
            command,
            confirmed,
          }),
        });
        if (!response.ok) {
          const { error, code } = await readError(response);
          if (code === "confirmation_required") {
            store.remove(sessionId, id);
            setConfirmation({ kind, command, message: error });
            return;
          }
          finish(null, error, false);
          return;
        }
        const immediate = await readTerminalExecImmediateResponse(response);
        if (immediate) {
          store.append(
            sessionId,
            id,
            [immediate.stdout, immediate.stderr].filter(Boolean).join("\n")
          );
          finish(immediate.exitCode, immediate.error);
          return;
        }
        let exitCode: number | null = null;
        let error: string | undefined;
        await consumeTerminalExecStream(response, (event) => {
          switch (event.type) {
            case "log": {
              store.append(sessionId, id, event.data);
              break;
            }
            case "done": {
              exitCode = event.exitCode;
              break;
            }
            case "error": {
              error = event.data;
              break;
            }
            case "cancelled": {
              error = "Command cancelled.";
              // No default
              break;
            }
          }
        });
        finish(exitCode, error);
      } catch (cause) {
        finish(
          null,
          cause instanceof Error && cause.name !== "TypeError"
            ? cause.message
            : RUN_FAILED
        );
      }
    },
    [openCommands, sandboxId, sessionId]
  );

  const runCheck = useCallback(
    (kind: CheckKind) => {
      const { command } = checkFor(kind);
      if (command) void run(kind, command);
    },
    [checkFor, run]
  );
  const runCustom = useCallback(
    (command: string) => void run("custom", command),
    [run]
  );
  const confirm = useCallback(() => {
    if (!confirmation) return;
    setConfirmation(null);
    void run(confirmation.kind, confirmation.command, true);
  }, [confirmation, run]);

  return {
    disabledReason,
    loadChecks,
    checkFor,
    runCheck,
    runCustom,
    confirmation,
    confirm,
    cancelConfirmation: useCallback(() => setConfirmation(null), []),
  };
}
