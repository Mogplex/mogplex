"use client";

import { create } from "zustand";
import {
  finishedCommandState,
  type CommandsTabState,
} from "@/lib/control/commands-tab";
import type { OperatorCommandKind } from "@/lib/control/operator-commands";

/** A command the operator started from this browser, while its output streams. */
export type LiveOperatorCommand = {
  id: string;
  kind: OperatorCommandKind;
  command: string;
  state: "running" | CommandsTabState;
  exitCode: number | null;
  durationMs: number | null;
  output: string;
  startedAt: number;
};

// The drawer shows output; the stored record keeps the tail the agent reads.
const LIVE_OUTPUT_CHARS = 40_000;

type State = {
  sessions: Record<string, LiveOperatorCommand[]>;
  start: (
    sessionId: string,
    command: Pick<LiveOperatorCommand, "id" | "kind" | "command" | "startedAt">
  ) => void;
  append: (sessionId: string, id: string, text: string) => void;
  finish: (
    sessionId: string,
    id: string,
    result: {
      exitCode: number | null;
      error?: string;
      finishedAt: number;
      /** False when the server refused the command before it started. */
      started: boolean;
    }
  ) => void;
  remove: (sessionId: string, id: string) => void;
};

function update(
  state: State,
  sessionId: string,
  id: string,
  change: (entry: LiveOperatorCommand) => LiveOperatorCommand
) {
  const entries = state.sessions[sessionId];
  if (!entries?.some((entry) => entry.id === id)) return state;
  return {
    sessions: {
      ...state.sessions,
      [sessionId]: entries.map((entry) =>
        entry.id === id ? change(entry) : entry
      ),
    },
  };
}

export const useOperatorCommandsStore = create<State>((set) => ({
  sessions: {},
  start: (sessionId, command) =>
    set((state) => ({
      sessions: {
        ...state.sessions,
        [sessionId]: [
          ...(state.sessions[sessionId] ?? []),
          {
            ...command,
            state: "running",
            exitCode: null,
            durationMs: null,
            output: "",
          },
        ],
      },
    })),
  append: (sessionId, id, text) =>
    set((state) =>
      update(state, sessionId, id, (entry) => ({
        ...entry,
        output: (entry.output + text).slice(-LIVE_OUTPUT_CHARS),
      }))
    ),
  finish: (sessionId, id, result) =>
    set((state) =>
      update(state, sessionId, id, (entry) => ({
        ...entry,
        state: finishedCommandState(result.exitCode, result),
        exitCode: result.exitCode,
        durationMs: Math.max(0, result.finishedAt - entry.startedAt),
        output: result.error
          ? `${entry.output}${entry.output && !entry.output.endsWith("\n") ? "\n" : ""}${result.error}`
          : entry.output,
      }))
    ),
  remove: (sessionId, id) =>
    set((state) => ({
      sessions: {
        ...state.sessions,
        [sessionId]: (state.sessions[sessionId] ?? []).filter(
          (entry) => entry.id !== id
        ),
      },
    })),
}));

const EMPTY: LiveOperatorCommand[] = [];

export function useLiveOperatorCommands(sessionId: string) {
  return useOperatorCommandsStore(
    (state) => state.sessions[sessionId] ?? EMPTY
  );
}
