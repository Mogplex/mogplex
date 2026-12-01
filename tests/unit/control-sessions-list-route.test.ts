import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createControlSessionsGetHandler } from "../../app/api/control/sessions/route";
import type { LoadSessionQueues } from "../../lib/control/session-queue-store";
import type { ControlSessionQueue } from "../../lib/control/session-types";

function fixture(unauthorized = false, failed = false) {
  const client = createClient("https://db.example.test", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        if (failed)
          return Response.json(
            { message: "Database unavailable" },
            { status: 500 }
          );
        const url = new URL(String(input));
        if (url.searchParams.get("user_id") !== "eq.owner")
          return Response.json([]);
        return Response.json([
          {
            id:
              url.searchParams.get("archived") === "eq.true"
                ? "archived-chat"
                : "active-chat",
          },
        ]);
      },
    },
  });
  return createControlSessionsGetHandler({
    client,
    requireUserId: async () =>
      unauthorized
        ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        : "owner",
    loadQueues: async () => new Map(),
  });
}

test("session lists default to active and allow the authenticated user's archive", async () => {
  const handler = fixture();
  assert.deepEqual(
    await (
      await handler(new Request("https://app.test/api/control/sessions"))
    ).json(),
    [{ id: "active-chat" }]
  );
  assert.deepEqual(
    await (
      await handler(
        new Request("https://app.test/api/control/sessions?archived=true")
      )
    ).json(),
    [{ id: "archived-chat" }]
  );
});

test("session lists reject unauthorized access and invalid archive or page options", async () => {
  assert.equal(
    (
      await fixture(true)(
        new Request("https://app.test/api/control/sessions?archived=true")
      )
    ).status,
    401
  );
  for (const query of [
    "archived=all",
    "order=nope",
    "order=id&after=nope",
    "after=00000000-0000-4000-8000-000000000001",
  ]) {
    assert.equal(
      (
        await fixture()(
          new Request(`https://app.test/api/control/sessions?${query}`)
        )
      ).status,
      400
    );
  }
  assert.equal(
    (
      await fixture(
        false,
        true
      )(new Request("https://app.test/api/control/sessions?archived=true"))
    ).status,
    500
  );
});

const QUEUE: ControlSessionQueue = {
  status: "needs_input",
  displayTitle: "Fix header",
  repo: "acme/widgets",
  branch: "fix/header",
  pullRequest: null,
  costCents: 42,
  startedAt: null,
};

function queueFixture(loadQueues: LoadSessionQueues) {
  const client = createClient("https://db.example.test", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) =>
        Response.json([
          {
            id:
              new URL(String(input)).searchParams.get("archived") === "eq.true"
                ? "archived-chat"
                : "active-chat",
          },
        ]),
    },
  });
  return createControlSessionsGetHandler({
    client,
    requireUserId: async () => "owner",
    loadQueues,
  });
}

test("active session lists carry each session's queue state for the signed-in user", async () => {
  const reads: { userId: string; ids: string[] }[] = [];
  const handler = queueFixture(async (userId, ids) => {
    reads.push({ userId, ids });
    return new Map([["active-chat", QUEUE]]);
  });
  const body = await (
    await handler(new Request("https://app.test/api/control/sessions"))
  ).json();
  assert.deepEqual(body, [{ id: "active-chat", queue: QUEUE }]);
  assert.deepEqual(reads, [{ userId: "owner", ids: ["active-chat"] }]);
});

test("archived session lists skip queue state", async () => {
  let reads = 0;
  const handler = queueFixture(async () => {
    reads++;
    return new Map();
  });
  const body = await (
    await handler(
      new Request("https://app.test/api/control/sessions?archived=true")
    )
  ).json();
  assert.deepEqual(body, [{ id: "archived-chat" }]);
  assert.equal(reads, 0);
});

test("session lists still load when queue state cannot be read", async () => {
  const handler = queueFixture(async () => {
    throw new Error("connection refused");
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = await handler(
      new Request("https://app.test/api/control/sessions")
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ id: "active-chat" }]);
  } finally {
    console.error = originalError;
  }
});
