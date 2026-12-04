import assert from "node:assert/strict";
import test from "node:test";
import {
  ENABLED,
  TOGGLED,
  withModelSettingsDatabase,
} from "./helpers/model-settings-database";

const BURST = 5;

/** What the limit claim returns for a user who is over the chat limit. */
const LIMITED = {
  allowed: false,
  claim_id: null,
  code: "chat_rate_limited",
  error: "Too many chat requests. Try again shortly.",
  reason: "chat_per_minute",
  retry_after_seconds: 30,
  limit_name: "chat_per_minute",
  limit_value: 20,
  window_seconds: 60,
};

function controlRequest(model: string) {
  return new Request("http://localhost/api/control/chat", {
    method: "POST",
    body: JSON.stringify({
      model,
      messages: [
        { id: "u", role: "user", parts: [{ type: "text", text: "Fix it" }] },
      ],
    }),
  });
}

function chatRequest(model: string) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: "hi" }],
    }),
  });
}

test("a burst of rate-limited chat and Control requests should read model settings once, and a settings write should force a fresh read", async () => {
  const { createChatPostHandler } = await import("@/app/api/chat/route");
  const { runAuthorizedControlChat } =
    await import("@/lib/control/chat/authorized-request");
  const { createModelsPatchHandler } = await import("@/app/api/models/route");
  await withModelSettingsDatabase(
    async ({ catalogReads }) => {
      const chat = createChatPostHandler({
        requireUserId: async () => "user-1",
        resolveChatSessionContext: async (_request, _userId, body) => body,
      });

      const control = await Promise.all(
        Array.from({ length: BURST }, () =>
          runAuthorizedControlChat(controlRequest(TOGGLED), "user-1", {
            onCompletion: () => undefined,
          })
        )
      );
      const chats = await Promise.all(
        Array.from({ length: BURST }, () => chat(chatRequest(TOGGLED)))
      );

      // Every request reached the limit claim; the gate let them all through.
      assert.deepEqual(
        [...control, ...chats].map((response) => response.status),
        Array.from({ length: BURST * 2 }, () => 429)
      );
      // One read per surface for the whole burst (it was 3 queries per request).
      assert.equal(catalogReads(), 2);

      const toggle = await createModelsPatchHandler({
        requireUserId: async () => "user-1",
      })(
        new Request("http://localhost/api/models", {
          method: "PATCH",
          body: JSON.stringify({ model_id: TOGGLED, is_enabled: false }),
        })
      );
      assert.equal(toggle.status, 200);

      const before = catalogReads();
      const rejected = await runAuthorizedControlChat(
        controlRequest(TOGGLED),
        "user-1",
        { onCompletion: () => undefined }
      );
      assert.equal(rejected.status, 403);
      assert.equal((await rejected.json()).code, "model_not_enabled");
      assert.equal(catalogReads() - before, 1, "one fresh read, no reread");

      const stillAllowed = await chat(chatRequest(ENABLED));
      assert.equal(stillAllowed.status, 429);
      assert.equal(catalogReads() - before, 2, "chat reads fresh once too");
    },
    { rpc: { claim_chat_limit_admission: [LIMITED] } }
  );
});
