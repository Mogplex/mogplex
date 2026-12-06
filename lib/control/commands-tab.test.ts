import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import {
  buildCommandsTabEntries,
  finishedCommandState,
  summarizeCommands,
} from "./commands-tab";
import {
  buildOperatorCommandMessage,
  buildOperatorCommandRecord,
} from "./operator-commands";

const agentMessage: UIMessage = {
  id: "answer",
  role: "assistant",
  parts: [
    {
      type: "dynamic-tool",
      toolName: "run_command",
      toolCallId: "call",
      state: "output-available",
      input: { command: "pnpm lint" },
      output: { exitCode: 0, stdout: "clean", stderr: "" },
    },
  ],
};

const stored = buildOperatorCommandMessage(
  buildOperatorCommandRecord({
    id: "cmd-1",
    kind: "test",
    command: "CI=1 pnpm run test",
    sandboxId: "sandbox-1",
    exitCode: 1,
    durationMs: 3200,
    stdout: "1 failing",
    stderr: "",
    finishedAt: new Date("2026-12-01T12:00:00Z"),
  })
);

describe("buildCommandsTabEntries", () => {
  it("should label agent and operator commands with their exit codes in transcript order", () => {
    const entries = buildCommandsTabEntries([agentMessage, stored], []);
    expect(
      entries.map((entry) => [entry.source, entry.command, entry.exitCode])
    ).toEqual([
      ["agent", "pnpm lint", 0],
      ["operator", "CI=1 pnpm run test", 1],
    ]);
    expect(entries[1]).toMatchObject({ state: "failed", durationMs: 3200 });
    expect(entries[1].lines).toContain("1 failing");
  });

  it("should prefer live output for a stored command and append unstored live commands", () => {
    const entries = buildCommandsTabEntries(
      [stored],
      [
        {
          id: "cmd-1",
          command: "CI=1 pnpm run test",
          state: "failed",
          exitCode: 1,
          durationMs: 3300,
          output: "full live output",
        },
        {
          id: "cmd-2",
          command: "ls",
          state: "running",
          exitCode: null,
          durationMs: null,
          output: "",
        },
      ]
    );
    expect(entries.map((entry) => entry.id)).toEqual(["cmd-1", "cmd-2"]);
    expect(entries[0].lines).toEqual(["full live output"]);
    expect(entries[1]).toMatchObject({ source: "operator", state: "running" });
    expect(entries[1].exitCode).toBeUndefined();
  });
});

describe("unconfirmed results", () => {
  it("should show a stored record without an exit code as unconfirmed, not failed", () => {
    const unconfirmed = buildOperatorCommandMessage(
      buildOperatorCommandRecord({
        id: "cmd-3",
        kind: "build",
        command: "CI=1 pnpm run build",
        sandboxId: "sandbox-1",
        exitCode: null,
        durationMs: 900,
        stdout: "",
        stderr: "",
        error: "The connection ended before the command finished.",
        finishedAt: new Date("2026-12-01T12:00:00Z"),
      })
    );
    const [entry] = buildCommandsTabEntries([unconfirmed], []);
    expect(entry).toMatchObject({ state: "unconfirmed", exitCode: null });
    expect(entry.lines).toContain(
      "The connection ended before the command finished."
    );
  });

  it("should map a finished live command to done, failed or unconfirmed", () => {
    expect(finishedCommandState(0, { started: true })).toBe("done");
    expect(finishedCommandState(2, { started: true })).toBe("failed");
    expect(finishedCommandState(null, { started: true })).toBe("unconfirmed");
    expect(finishedCommandState(null, { started: false })).toBe("failed");
  });
});

describe("summarizeCommands", () => {
  it("should count commands and describe the newest one with its exit code and duration", () => {
    const entries = buildCommandsTabEntries([agentMessage, stored], []);
    expect(summarizeCommands(entries)).toEqual({
      count: 2,
      last: "CI=1 pnpm run test · exit 1 · 3.2s",
    });
  });

  it("should report no summary when nothing ran", () => {
    expect(summarizeCommands([])).toEqual({ count: 0, last: null });
  });

  it("should mark a live command as running until it exits", () => {
    const entries = buildCommandsTabEntries(
      [],
      [
        {
          id: "live",
          command: "pnpm build",
          state: "running",
          exitCode: null,
          durationMs: null,
          output: "",
        },
      ]
    );
    expect(summarizeCommands(entries).last).toBe("pnpm build · running");
  });
});
