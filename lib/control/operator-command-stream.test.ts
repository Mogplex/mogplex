import { describe, expect, it } from "vitest";
import {
  immediateOperatorCommandRecord,
  observeOperatorCommandStream,
  type OperatorCommandRun,
} from "./operator-command-stream";
import { operatorCommandNote } from "./operator-commands";

const run: OperatorCommandRun = {
  id: "cmd-1",
  kind: "test",
  command: "CI=1 pnpm run test",
  sandboxId: "sandbox-1",
  startedAt: 1000,
};

function stream(events: unknown[]) {
  return new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")
  ).body!;
}

function clock(...times: number[]) {
  return () => times.shift() ?? 99_999;
}

describe("observeOperatorCommandStream", () => {
  it("should record the exit code, output and time to the done event", async () => {
    const record = await observeOperatorCommandStream(
      stream([
        { type: "run", cmdId: "c" },
        { type: "log", stream: "stdout", data: "ok 1\n" },
        { type: "log", stream: "stderr", data: "warn\n" },
        { type: "done", exitCode: 1, cwd: "/vercel/sandbox" },
      ]),
      run,
      clock(4500)
    );
    expect(record).toMatchObject({
      id: "cmd-1",
      exitCode: 1,
      stdout: "ok 1\n",
      stderr: "warn\n",
      durationMs: 3500,
    });
    expect(record.error).toBeUndefined();
  });

  it("should keep the exec error and no exit code when the command errors", async () => {
    const record = await observeOperatorCommandStream(
      stream([{ type: "error", data: "Sandbox stopped" }]),
      run,
      clock(2000)
    );
    expect(record).toMatchObject({ exitCode: null, error: "Sandbox stopped" });
  });

  it("should record an unconfirmed result when the stream ends early", async () => {
    const record = await observeOperatorCommandStream(
      stream([{ type: "log", stream: "stdout", data: "partial" }]),
      run,
      clock(3000)
    );
    expect(record.exitCode).toBeNull();
    expect(record.stdout).toBe("partial");
    expect(record.error).toMatch(
      /connection ended before the command finished/i
    );
  });
});

describe("immediateOperatorCommandRecord", () => {
  it("should carry the exec route's error into the record and the agent note", () => {
    const record = immediateOperatorCommandRecord(
      run,
      {
        exitCode: 1,
        stdout: "",
        stderr: "",
        error: "Interactive commands are not supported here.",
      },
      1500
    );
    expect(record).toMatchObject({
      exitCode: 1,
      durationMs: 500,
      error: "Interactive commands are not supported here.",
    });
    expect(operatorCommandNote(record)).toContain(
      "Interactive commands are not supported here."
    );
  });

  it("should treat a missing or non-integer exit code as unconfirmed", () => {
    expect(
      immediateOperatorCommandRecord(run, { exitCode: "0" }, 1000).exitCode
    ).toBeNull();
    expect(
      immediateOperatorCommandRecord(run, { exitCode: 0, error: "  " }, 1000)
        .error
    ).toBeUndefined();
  });
});
