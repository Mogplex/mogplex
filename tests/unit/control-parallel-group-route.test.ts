import assert from "node:assert/strict";
import test from "node:test";
import { NextResponse } from "next/server";
import { createParallelGroupGetHandler } from "../../app/api/control/parallel/[groupId]/route";
import type { loadParallelGroupRows } from "../../lib/control/parallel-runs-store";

const GROUP = "6f1c2a8e-4b1d-4c2e-9a7b-0d3e5f6a7b8c";
type Rows = Awaited<ReturnType<typeof loadParallelGroupRows>>;

function rowsFor(userId: string): Rows {
  if (userId !== "owner")
    return { sessions: [], queues: new Map(), executions: [] };
  return {
    sessions: ["lane-a", "lane-b"].map((id) => ({
      id,
      title: "Add dark mode",
      model_id: id === "lane-a" ? "openai/gpt-5" : "anthropic/claude-sonnet-5",
      archived: false,
    })),
    queues: new Map([
      [
        "lane-b",
        {
          status: "running" as const,
          displayTitle: "Add dark mode",
          repo: "acme/widgets",
          branch: null,
          pullRequest: null,
          costCents: 1,
          startedAt: "2026-12-01T10:00:00Z",
        },
      ],
    ]),
    executions: [],
  };
}

function handler(
  options: { userId?: string; unauthorized?: boolean; fail?: boolean } = {}
) {
  const loads: Array<{ userId: string; groupId: string }> = [];
  const get = createParallelGroupGetHandler({
    requireUserId: async () =>
      options.unauthorized
        ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        : (options.userId ?? "owner"),
    loadRows: async (input) => {
      loads.push({ userId: input.userId, groupId: input.groupId });
      if (options.fail) throw new Error("connection reset");
      return rowsFor(input.userId);
    },
  });
  const call = (groupId: string) =>
    get(new Request(`https://app.test/api/control/parallel/${groupId}`), {
      params: Promise.resolve({ groupId }),
    });
  return { call, loads };
}

test("parallel group route returns every lane's summary for the owner in lane order", async () => {
  const { call, loads } = handler();
  const response = await call(GROUP.toUpperCase());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.groupId, GROUP);
  assert.deepEqual(
    body.lanes.map(
      (lane: {
        lane: number;
        sessionId: string;
        queue?: { status: string };
      }) => [lane.lane, lane.sessionId, lane.queue?.status ?? null]
    ),
    [
      [1, "lane-a", null],
      [2, "lane-b", "running"],
    ]
  );
  assert.deepEqual(loads, [{ userId: "owner", groupId: GROUP }]);
});

test("parallel group route hides other users' groups as not found", async () => {
  const response = await handler({ userId: "intruder" }).call(GROUP);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Not found" });
});

test("parallel group route rejects unauthenticated requests and invalid ids before loading", async () => {
  const unauthorized = handler({ unauthorized: true });
  assert.equal((await unauthorized.call(GROUP)).status, 401);
  assert.equal(unauthorized.loads.length, 0);

  const invalid = handler();
  const response = await invalid.call("not-a-group");
  assert.equal(response.status, 400);
  assert.equal(invalid.loads.length, 0);
});

test("parallel group route reports a load failure without leaking the cause", async () => {
  const response = await handler({ fail: true }).call(GROUP);
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.equal(body.error, "Could not load these sessions. Try again.");
  assert.doesNotMatch(JSON.stringify(body), /connection reset/);
});
