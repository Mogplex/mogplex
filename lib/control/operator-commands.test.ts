import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import {
  buildOperatorCommandMessage,
  buildOperatorCommandRecord,
  collectOperatorCommands,
  isOperatorCommandMessage,
  operatorCommandNote,
  operatorCommandsForModel,
  operatorCommandStatus,
  placeOperatorCommandMessage,
  readOperatorCommand,
} from "./operator-commands";

function record(
  overrides: Partial<Parameters<typeof buildOperatorCommandRecord>[0]> = {}
) {
  return buildOperatorCommandRecord({
    id: "cmd-1",
    kind: "test",
    command: "CI=1 pnpm run test",
    sandboxId: "sandbox-1",
    exitCode: 1,
    durationMs: 12_400,
    stdout: "ok 1\nnot ok 2 - adds numbers\n",
    stderr: "",
    finishedAt: new Date("2026-12-01T12:00:00Z"),
    ...overrides,
  });
}

const user = (id: string): UIMessage => ({
  id,
  role: "user",
  parts: [{ type: "text", text: "Fix it" }],
});
const assistant = (id: string, pendingApproval = false): UIMessage => ({
  id,
  role: "assistant",
  parts: pendingApproval
    ? [
        {
          type: "tool-git_push",
          toolCallId: "push",
          state: "approval-requested",
          input: {},
          approval: { id: "approval-1" },
        },
      ]
    : [{ type: "text", text: "Done" }],
});

describe("operator command status", () => {
  it("should pass only on exit 0 and mark a missing exit code unconfirmed", () => {
    expect(operatorCommandStatus({ exitCode: 0 })).toBe("passed");
    expect(operatorCommandStatus({ exitCode: 2 })).toBe("failed");
    expect(operatorCommandStatus({ exitCode: null })).toBe("unconfirmed");
  });
});

describe("operatorCommandNote", () => {
  it("should tell the agent who ran what, how it ended, and the failing output", () => {
    const note = operatorCommandNote(record());
    expect(note).toContain("The user ran `CI=1 pnpm run test`");
    expect(note).toContain("exited 1 (failed) after 12.4s");
    expect(note).toContain("not a new request");
    expect(note).toContain("not ok 2 - adds numbers");
  });

  it("should keep only the last lines of long output", () => {
    const stdout = Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n");
    const note = operatorCommandNote(record({ stdout }));
    expect(note).toContain("line 49");
    expect(note).not.toContain("line 10\n");
  });
});

describe("operator command messages", () => {
  it("should round-trip the record through a system message", () => {
    const message = buildOperatorCommandMessage(record());
    expect(message.role).toBe("system");
    expect(message.id).toBe("operator-command-cmd-1");
    expect(isOperatorCommandMessage(message)).toBe(true);
    expect(readOperatorCommand(message.metadata)?.exitCode).toBe(1);
    expect(collectOperatorCommands([user("u"), message])).toHaveLength(1);
  });

  it("should reject metadata that is not an operator record", () => {
    expect(readOperatorCommand({ operator_command: { id: "x" } })).toBeNull();
    expect(isOperatorCommandMessage({ role: "system", metadata: {} })).toBe(
      false
    );
  });

  it("should give the model the note as user context and leave other messages alone", () => {
    const note = buildOperatorCommandMessage(record());
    const reply = assistant("a");
    const projected = operatorCommandsForModel([user("u"), note, reply]);
    expect(projected[1]).toMatchObject({ role: "user", id: note.id });
    expect(projected[1].metadata).toBeUndefined();
    expect(projected[1].parts[0]).toMatchObject({ type: "text" });
    expect(projected[2]).toBe(reply);
  });
});

describe("placeOperatorCommandMessage", () => {
  const note = buildOperatorCommandMessage(record());

  it("should append after a finished turn", () => {
    const placed = placeOperatorCommandMessage(
      [user("u"), assistant("a")],
      note,
      { turnActive: false }
    );
    expect(placed?.map((m) => m.id)).toEqual(["u", "a", note.id]);
  });

  it("should keep a pending approval as the final message", () => {
    const placed = placeOperatorCommandMessage(
      [user("u"), assistant("a", true)],
      note,
      { turnActive: false }
    );
    expect(placed?.map((m) => m.id)).toEqual(["u", note.id, "a"]);
  });

  it("should go before the running turn's assistant message", () => {
    const placed = placeOperatorCommandMessage(
      [user("u"), assistant("a")],
      note,
      { turnActive: true }
    );
    expect(placed?.map((m) => m.id)).toEqual(["u", note.id, "a"]);
  });

  it("should append when the running turn has no assistant message yet", () => {
    const placed = placeOperatorCommandMessage(
      [user("u1"), assistant("a1"), user("u2")],
      note,
      { turnActive: true }
    );
    expect(placed?.map((m) => m.id)).toEqual(["u1", "a1", "u2", note.id]);
  });

  it("should not store the same command twice", () => {
    expect(
      placeOperatorCommandMessage([user("u"), note], note, {
        turnActive: false,
      })
    ).toBeNull();
  });
});
