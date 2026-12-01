import assert from "node:assert/strict";
import test from "node:test";
import type { CommandEvidence } from "@/lib/control/types";
import { commandFields } from "../../components/control/command-evidence";

type Case = {
  name: string;
  toolName: string;
  input: unknown;
  output: unknown;
  expected: CommandEvidence | undefined;
};

const CASES: Case[] = [
  {
    name: "a non-shell tool contributes nothing",
    toolName: "read_file",
    input: { path: "a.ts", command: "cat a.ts" },
    output: { content: "x" },
    expected: undefined,
  },
  {
    name: "a shell tool called without a command contributes nothing",
    toolName: "run_command",
    input: { cwd: "/repo" },
    output: { stdout: "x", exitCode: 0 },
    expected: undefined,
  },
  {
    name: "snake_case exit_code is read",
    toolName: "run_command",
    input: { command: "make" },
    output: { stdout: "", stderr: "boom", exit_code: 3 },
    expected: { command: "make", exitCode: 3, stdout: "", stderr: "boom" },
  },
  {
    name: "a bare string output is the command's stdout",
    toolName: "bash",
    input: { command: "ls" },
    output: "a.ts\nb.ts\n",
    expected: { command: "ls", stdout: "a.ts\nb.ts", stderr: "" },
  },
  {
    name: "a payload under output is the command's stdout",
    toolName: "terminal_exec",
    input: { command: "pnpm -v" },
    output: { output: "10.0.0", exitCode: 0 },
    expected: { command: "pnpm -v", exitCode: 0, stdout: "10.0.0", stderr: "" },
  },
];

for (const { name, toolName, input, output, expected } of CASES) {
  test(`commandFields: ${name}`, () => {
    assert.deepEqual(
      commandFields(toolName, input, output, true).command,
      expected
    );
  });
}

test("command output keeps stack traces, local URLs and provider errors verbatim", () => {
  const stderr = [
    "TypeError: x is not a function",
    "    at foo (/app/x.js:1:1)",
    "GET http://localhost:3000/api failed",
    "database connection error: postgres refused",
  ].join("\n");

  const evidence = commandFields(
    "run_command",
    { command: "node x.js" },
    { stdout: "Listening on http://localhost:3000", stderr, exitCode: 1 },
    true
  ).command;

  assert.equal(evidence?.stderr, stderr);
  assert.equal(evidence?.stdout, "Listening on http://localhost:3000");
});

test("command output still redacts secrets", () => {
  const evidence = commandFields(
    "run_command",
    { command: "curl -H 'Authorization: Bearer sk-secretvalue123456789' x" },
    { stdout: "token=sk-secretvalue123456789", exitCode: 0 },
    true
  ).command;

  assert.doesNotMatch(JSON.stringify(evidence), /sk-secretvalue/);
});

test("a cached output is keyed on the tool and command that produced it", () => {
  const output = { stdout: "same", exitCode: 0 };

  const first = commandFields("run_command", { command: "a" }, output, true);
  const second = commandFields("run_command", { command: "b" }, output, true);

  assert.equal(first.command?.command, "a");
  assert.equal(second.command?.command, "b");
});

test("an unfinished output is read again on every build", () => {
  const output = { stdout: "partial" };

  commandFields("run_command", { command: "pnpm test" }, output, false);
  output.stdout = "partial\nmore";
  const later = commandFields(
    "run_command",
    { command: "pnpm test" },
    output,
    false
  );

  assert.equal(later.command?.stdout, "partial\nmore");
});
