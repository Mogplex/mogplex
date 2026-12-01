import assert from "node:assert/strict";
import test from "node:test";
import type { UIMessage } from "ai";
import type { TimelineEvent, ToolEvent } from "@/lib/control/types";
import {
  activityKind,
  groupTimelineActivity,
  summarizeActivity,
  type ActivityMember,
} from "../../components/control/activity-summary";
import { buildCombinedTimeline } from "../../components/control/build-combined-timeline";
import { commandOutput } from "../../components/control/command-evidence";

const PATCH = [
  "diff --git a/app/page.tsx b/app/page.tsx",
  "--- a/app/page.tsx",
  "+++ b/app/page.tsx",
  "@@ -1,2 +1,2 @@",
  "-old",
  "+new",
].join("\n");

type ToolPart = {
  type: `tool-${string}`;
  toolCallId: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
};

function tool(
  name: string,
  input: unknown,
  output?: unknown,
  state = output === undefined ? "input-available" : "output-available"
): ToolPart {
  return {
    type: `tool-${name}`,
    toolCallId: `${name}-${JSON.stringify(input)}`,
    state,
    input,
    output,
  };
}

function conversation(
  parts: Array<ToolPart | { type: "text"; text: string; state?: string }>
) {
  return [
    {
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "Fix the page" }],
    },
    { id: "a1", role: "assistant", parts },
  ] as unknown as UIMessage[];
}

function toolEvent(overrides: Partial<ToolEvent>): ToolEvent {
  return {
    kind: "tool",
    label: "TOOL",
    time: "now",
    body: "tool",
    state: "done",
    ...overrides,
  };
}

function member(event: ToolEvent, index: number): ActivityMember {
  return { event, index, kind: activityKind(event.toolName) };
}

test("consecutive tool work between messages folds into one group with the edit's patch", () => {
  const events = buildCombinedTimeline(
    undefined,
    conversation([
      tool("read_file", { path: "app/page.tsx" }, { content: "old" }),
      tool(
        "run_command",
        { command: "git grep old" },
        { stdout: "app/page.tsx:1:old", exitCode: 0 }
      ),
      tool("edit_file", { path: "app/page.tsx" }, { ok: true, diff: PATCH }),
      { type: "text", text: "Updated the page." },
    ])
  );

  const items = groupTimelineActivity(events);

  assert.deepEqual(
    items.map((item) =>
      item.type === "activity" ? "activity" : item.event.kind
    ),
    ["user", "activity", "assistant"]
  );
  const group = items[1];
  assert.equal(group.type, "activity");
  if (group.type !== "activity") return;
  assert.deepEqual(
    group.members.map((entry) => entry.kind),
    ["read", "command", "edit"]
  );
  assert.equal(group.members[2].diff?.patch, PATCH);
  assert.equal(
    summarizeActivity(group.members, () => false).label,
    "Read 1 file · Ran 1 command · Edited 1 file"
  );
});

test("approvals, failures, variable requests, and verification never fold into a group", () => {
  const events: TimelineEvent[] = [
    toolEvent({ toolName: "read_file", details: "a.ts" }),
    {
      kind: "approval",
      label: "APPROVAL",
      time: "now",
      body: "run_command requires approval",
      approvalText: "",
      resolved: "",
    },
    toolEvent({ toolName: "read_file", details: "b.ts" }),
    {
      kind: "fail",
      label: "STEP 1",
      time: "now",
      body: "run_command failed",
      log: "exit 1",
    },
    toolEvent({ toolName: "search_repo", details: "needle" }),
    {
      kind: "env_request",
      label: "VARIABLES",
      time: "now",
      body: "Needs keys",
      repoId: "r",
      names: ["KEY"],
      missing: ["KEY"],
    },
    {
      kind: "diff",
      label: "DIFF",
      time: "now",
      body: "seed changes",
      files: [],
    },
  ];

  const items = groupTimelineActivity(events);

  assert.deepEqual(
    items.map((item) =>
      item.type === "activity"
        ? `activity:${item.members.length}`
        : item.event.kind
    ),
    [
      "activity:1",
      "approval",
      "activity:1",
      "fail",
      "activity:1",
      "env_request",
      "diff",
    ]
  );
  // Indexes stay those of the full timeline, which approvals respond by.
  assert.deepEqual(
    items.map((item) =>
      item.type === "activity" ? item.members[0].index : item.index
    ),
    [0, 1, 2, 3, 4, 5, 6]
  );
});

test("grouping respects section bounds and keeps a stable key from its first member", () => {
  const events: TimelineEvent[] = [
    toolEvent({ id: "t0", toolName: "read_file" }),
    { kind: "user", label: "YOU", time: "now", body: "next", id: "u2" },
    toolEvent({ id: "t2", toolName: "read_file" }),
    toolEvent({ id: "t3", toolName: "run_command" }),
  ];

  const items = groupTimelineActivity(events, 2, 4);

  assert.equal(items.length, 1);
  assert.equal(items[0].type === "activity" && items[0].key, "activity:t2");
});

test("the summary counts files, commands, edits, searches, and other tools", () => {
  const members = [
    toolEvent({ toolName: "read_file", details: "a.ts" }),
    toolEvent({ toolName: "read_file", details: "a.ts" }),
    toolEvent({ toolName: "read_file", details: "b.ts" }),
    toolEvent({ toolName: "run_command", details: "pnpm test" }),
    toolEvent({ toolName: "run_command", details: "pnpm lint" }),
    toolEvent({ toolName: "write_file", details: "c.ts" }),
    toolEvent({ toolName: "search_repo", details: "needle" }),
    toolEvent({ toolName: "list_files", details: "app" }),
    toolEvent({ toolName: "memory_write" }),
    toolEvent({ toolName: "web_fetch" }),
  ].map(member);

  assert.equal(
    summarizeActivity(members, () => false).label,
    "Read 2 files · Ran 2 commands · Edited 1 file · 2 searches · 2 other tools"
  );
});

test("the summary counts other tools instead of repeating a member's label", () => {
  const members = [
    member(toolEvent({ toolName: "read_file", details: "a.ts" }), 0),
    {
      event: {
        kind: "progress",
        label: "STEP 1",
        time: "now",
        body: "Sandbox ready",
        state: "done",
        toolName: "sandbox_start",
      },
      index: 1,
      kind: "other",
    },
  ] satisfies ActivityMember[];

  assert.equal(
    summarizeActivity(members, () => false).label,
    "Read 1 file · 1 other tool"
  );
});

test("the group status reports running, failed, unconfirmed, and complete in words", () => {
  const running = member(
    toolEvent({ toolName: "run_command", state: "running" }),
    0
  );
  const failed = member(
    toolEvent({ toolName: "run_command", state: "failed" }),
    1
  );
  const done = member(toolEvent({ toolName: "read_file" }), 2);

  const live = summarizeActivity([done, running], () => true);
  assert.equal(live.status, "running");
  assert.equal(live.statusText, "Running");

  const interrupted = summarizeActivity([done, running], () => false);
  assert.equal(interrupted.status, "unconfirmed");
  assert.equal(interrupted.statusText, "1 unconfirmed");

  const withFailure = summarizeActivity([done, failed, failed], () => false);
  assert.equal(withFailure.statusText, "2 failed");
  assert.equal(withFailure.failed, 2);

  assert.equal(summarizeActivity([done], () => false).statusText, "Complete");
});

test("a shell command carries its command text, exit code, and redacted output", () => {
  const [, event] = buildCombinedTimeline(
    undefined,
    conversation([
      tool(
        "run_command",
        { command: "API_TOKEN=sk-secretvalue123456789 pnpm test" },
        { stdout: "ok 1\nok 2", stderr: "warn: slow", exitCode: 0 }
      ),
    ])
  );

  assert.equal(event?.kind, "tool");
  const evidence = event?.kind === "tool" ? event.command : undefined;
  assert.equal(evidence?.exitCode, 0);
  assert.equal(evidence?.stdout, "ok 1\nok 2");
  assert.equal(evidence?.stderr, "warn: slow");
  assert.match(evidence?.command ?? "", /pnpm test$/);
  assert.doesNotMatch(JSON.stringify(event), /sk-secretvalue/);
});

test("a failed command stays its own failure card and still shows what ran", () => {
  const [, event] = buildCombinedTimeline(
    undefined,
    conversation([
      tool(
        "run_command",
        { command: "pnpm test" },
        { stdout: "1 passing", stderr: "1 failing", exitCode: 1 }
      ),
    ])
  );

  assert.equal(event?.kind, "fail");
  assert.equal(
    event?.kind === "fail" ? event.command?.command : undefined,
    "pnpm test"
  );
  assert.equal(event?.kind === "fail" ? event.command?.exitCode : undefined, 1);
});

test("non-shell tools carry no command evidence", () => {
  const [, event] = buildCombinedTimeline(
    undefined,
    conversation([
      tool(
        "read_file",
        { path: "a.ts", command: "not a shell" },
        { content: "x" }
      ),
    ])
  );

  assert.equal(event?.kind === "tool" && event.command, undefined);
});

test("failed command output leads with stderr", () => {
  const evidence = { command: "pnpm test", stdout: "out", stderr: "err" };

  assert.equal(commandOutput({ ...evidence, exitCode: 0 }, false), "out\nerr");
  assert.equal(commandOutput({ ...evidence, exitCode: 2 }, false), "err\nout");
  assert.equal(commandOutput(evidence, true), "err\nout");
});

test("assistant text that is still streaming is marked so the report is not clamped", () => {
  const events = buildCombinedTimeline(
    undefined,
    conversation([
      { type: "text", text: "Done part", state: "done" },
      { type: "text", text: "Still writing", state: "streaming" },
    ])
  );

  const assistants = events.filter((event) => event.kind === "assistant");
  assert.deepEqual(
    assistants.map(
      (event) => event.kind === "assistant" && event.streaming === true
    ),
    [false, true]
  );
});

test("edits count the files their patches touched, not the calls' argument names", () => {
  const patchFor = (path: string) =>
    `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-a\n+b`;
  const events = buildCombinedTimeline(
    undefined,
    conversation([
      tool(
        "apply_patch",
        { file_path: "a.ts" },
        { ok: true, patch: patchFor("a.ts") }
      ),
      tool(
        "apply_patch",
        { file_path: "b.ts" },
        { ok: true, patch: patchFor("b.ts") }
      ),
      tool(
        "apply_patch",
        { file_path: "a.ts" },
        { ok: true, patch: patchFor("a.ts") }
      ),
    ])
  );

  const [, group] = groupTimelineActivity(events);

  assert.equal(group?.type, "activity");
  if (group?.type !== "activity") return;
  assert.equal(
    summarizeActivity(group.members, () => false).label,
    "Edited 2 files"
  );
});
