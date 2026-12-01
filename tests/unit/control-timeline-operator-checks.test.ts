import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import { buildCombinedTimeline } from "../../components/control/build-combined-timeline";
import {
  buildOperatorCommandMessage,
  buildOperatorCommandRecord,
  type OperatorCommandKind,
} from "../../lib/control/operator-commands";

function operatorMessage(
  kind: OperatorCommandKind,
  exitCode: number | null,
  extra: { error?: string; stdout?: string } = {}
): UIMessage {
  return buildOperatorCommandMessage(
    buildOperatorCommandRecord({
      id: `cmd-${kind}-${exitCode}`,
      kind,
      command: kind === "custom" ? "ls -la" : `CI=1 pnpm run ${kind}`,
      sandboxId: "sandbox-1",
      exitCode,
      durationMs: 900,
      stdout: extra.stdout ?? "",
      stderr: "",
      error: extra.error,
      finishedAt: new Date("2026-12-01T12:00:00Z"),
    })
  );
}

const request: UIMessage = {
  id: "u1",
  role: "user",
  parts: [{ type: "text", text: "Fix the failing test" }],
};

test("a check the operator ran shows as a one-row verification card with its exit code", () => {
  const events = buildCombinedTimeline(
    [],
    [request, operatorMessage("test", 1, { stdout: "1 failing" })]
  );
  const card = events.find((event) => event.kind === "verification");
  assert.ok(card?.kind === "verification");
  assert.equal(card.body, "Tests failed · run by you");
  assert.equal(card.verification.verified, false);
  assert.deepEqual(card.verification.checks, [
    {
      kind: "test",
      command: "CI=1 pnpm run test",
      status: "failed",
      exitCode: 1,
      stdout: "1 failing",
      stderr: undefined,
      reason: undefined,
    },
  ]);
});

test("a passing operator check reads as passed", () => {
  const events = buildCombinedTimeline([], [operatorMessage("typecheck", 0)]);
  const card = events.find((event) => event.kind === "verification");
  assert.ok(card?.kind === "verification");
  assert.equal(card.body, "Typecheck passed · run by you");
  assert.equal(card.verification.checks[0].status, "passed");
  assert.equal(card.verification.verified, true);
});

test("a check without a confirmed exit code is never shown as passed", () => {
  const events = buildCombinedTimeline(
    [],
    [operatorMessage("lint", null, { error: "Command cancelled." })]
  );
  const card = events.find((event) => event.kind === "verification");
  assert.ok(card?.kind === "verification");
  assert.equal(card.body, "Lint result unconfirmed · run by you");
  assert.equal(card.verification.checks[0].status, "blocked");
  assert.equal(card.verification.checks[0].reason, "Command cancelled.");
});

test("custom commands and the agent note text never become timeline bubbles", () => {
  const events = buildCombinedTimeline(
    [],
    [request, operatorMessage("custom", 0)]
  );
  assert.deepEqual(
    events.map((event) => event.kind),
    ["user"]
  );
});
