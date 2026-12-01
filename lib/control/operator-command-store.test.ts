import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import {
  createOperatorCommandStore,
  type OperatorCommandDb,
} from "./operator-command-store";
import {
  buildOperatorCommandMessage,
  buildOperatorCommandRecord,
} from "./operator-commands";

type Call = { sql: string; values: unknown[]; inTransaction: boolean };

function fakeDb(input: { messages: UIMessage[] | null; callStatus?: string }) {
  const calls: Call[] = [];
  let transactions = 0;
  const respond = (sql: string) => {
    if (sql.includes("FROM control_sessions"))
      return input.messages ? [{ messages: input.messages }] : [];
    if (sql.includes("FROM ai_calls"))
      return input.callStatus ? [{ status: input.callStatus }] : [];
    return [];
  };
  const query =
    (inTransaction: boolean) => async (sql: string, values: unknown[]) => {
      calls.push({ sql, values, inTransaction });
      return { rows: respond(sql) };
    };
  const db: OperatorCommandDb = {
    query: query(false),
    async transaction(run) {
      transactions += 1;
      return run(query(true));
    },
  };
  return { db, calls, transactions: () => transactions };
}

const user: UIMessage = {
  id: "u1",
  role: "user",
  parts: [{ type: "text", text: "Fix it" }],
};
const answer = (pending = false): UIMessage => ({
  id: "a1",
  role: "assistant",
  parts: pending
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
const note = (stdout = "ok") =>
  buildOperatorCommandMessage(
    buildOperatorCommandRecord({
      id: "cmd-1",
      kind: "test",
      command: "CI=1 pnpm run test",
      sandboxId: "sandbox-1",
      exitCode: 0,
      durationMs: 10,
      stdout,
      stderr: "",
      finishedAt: new Date("2026-12-01T12:00:00Z"),
    })
  );
const written = (calls: Call[]) => {
  const update = calls.find((call) => call.sql.startsWith("UPDATE"));
  return update
    ? (JSON.parse(update.values[2] as string) as UIMessage[]).map((m) => m.id)
    : null;
};

describe("createOperatorCommandStore.save", () => {
  it("should lock the session row and write in the same transaction", async () => {
    const f = fakeDb({ messages: [user, answer()], callStatus: "success" });
    await createOperatorCommandStore(f.db).save("user-1", "session-1", note());
    expect(f.transactions()).toBe(1);
    expect(f.calls.every((call) => call.inTransaction)).toBe(true);
    expect(f.calls[0].sql).toMatch(/FOR UPDATE/);
    expect(f.calls[0].sql).toMatch(/user_id = \$2 AND archived = false/);
    expect(f.calls[0].values).toEqual(["session-1", "user-1"]);
    expect(f.calls.at(-1)?.sql).toMatch(/WHERE id = \$1 AND user_id = \$2/);
    expect(written(f.calls)).toEqual(["u1", "a1", "operator-command-cmd-1"]);
  });

  it("should place the note before a running turn's assistant message", async () => {
    const f = fakeDb({ messages: [user, answer()], callStatus: "streaming" });
    await createOperatorCommandStore(f.db).save("user-1", "session-1", note());
    expect(written(f.calls)).toEqual(["u1", "operator-command-cmd-1", "a1"]);
  });

  it("should keep a pending approval last", async () => {
    const f = fakeDb({ messages: [user, answer(true)], callStatus: "success" });
    await createOperatorCommandStore(f.db).save("user-1", "session-1", note());
    expect(written(f.calls)).toEqual(["u1", "operator-command-cmd-1", "a1"]);
  });

  it("should not write when the session is missing or the note is stored", async () => {
    const missing = fakeDb({ messages: null });
    expect(
      await createOperatorCommandStore(missing.db).save("u", "s", note())
    ).toBe("not_found");
    expect(written(missing.calls)).toBeNull();

    const stored = fakeDb({ messages: [user, note()] });
    expect(
      await createOperatorCommandStore(stored.db).save("u", "s", note())
    ).toBe("exists");
    expect(written(stored.calls)).toBeNull();
  });

  it("should redact secrets before storing", async () => {
    const f = fakeDb({ messages: [user] });
    await createOperatorCommandStore(f.db).save(
      "user-1",
      "session-1",
      note("token ghp_abcdefghijklmnopqrstuvwxyz0123456789")
    );
    const update = f.calls.find((call) => call.sql.startsWith("UPDATE"));
    expect(update?.values[2]).not.toContain(
      "ghp_abcdefghijklmnopqrstuvwxyz0123456789"
    );
  });
});

describe("createOperatorCommandStore.loadSession", () => {
  it("should scope the session to its owner", async () => {
    const f = fakeDb({ messages: null });
    expect(
      await createOperatorCommandStore(f.db).loadSession("user-1", "session-1")
    ).toBeNull();
    expect(f.calls[0].sql).toMatch(/user_id = \$2 AND archived = false/);
    expect(f.calls[0].inTransaction).toBe(false);
  });
});
