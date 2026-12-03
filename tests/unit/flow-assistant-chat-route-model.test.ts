import assert from "node:assert/strict";
import test from "node:test";
import {
  loadFlowAssistantChatRoute,
  makeRequest,
  params,
  allowLimits,
  noopRecord,
} from "./helpers/flow-assistant-chat-route-fixtures";

type StreamInput = {
  userId: string;
  teamId?: string | null;
  model?: string | null;
  messages: Array<{ role: string; parts: Array<{ type: string }> }>;
};

const PNG_DATA_URL = `data:image/png;base64,${Buffer.from("png").toString("base64")}`;

function userMessage(parts: unknown[]) {
  return { id: "user-1", role: "user", parts };
}

async function createHandler(
  stream: (input: StreamInput) => Promise<Response>,
  onRelease: (claimId: string) => void = () => undefined
) {
  const { createFlowAssistantChatPostHandler } =
    await loadFlowAssistantChatRoute();
  return createFlowAssistantChatPostHandler({
    requireUserId: async () => "user-1",
    resolveActiveTeamCapabilities: (async () => ({
      ok: true,
      teamId: "team-1",
      capabilities: new Set(["models.*"]),
    })) as never,
    streamFlowAssistantChat: stream as never,
    enforceChatLimits: allowLimits,
    releaseLimitClaim: (async (input: { claimId: string }) => {
      onRelease(input.claimId);
      return true;
    }) as never,
    recordLimitDecision: noopRecord,
  });
}

test("POST /api/flows/[id]/chat forwards the picked model and the attachments", async () => {
  const calls: StreamInput[] = [];
  const handler = await createHandler(async (input) => {
    calls.push(input);
    return new Response("ok");
  });

  const response = await handler(
    makeRequest({
      model: "openai/gpt-5.2",
      messages: [
        userMessage([
          { type: "text", text: "Use this screenshot" },
          {
            type: "file",
            mediaType: "image/png",
            filename: "s.png",
            url: PNG_DATA_URL,
          },
        ]),
      ],
    }),
    { params }
  );

  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.model, "openai/gpt-5.2");
  assert.equal(calls[0]?.teamId, "team-1");
  assert.deepEqual(
    calls[0]?.messages[0]?.parts.map((part) => part.type),
    ["text", "file"]
  );
});

test("POST /api/flows/[id]/chat passes no model when none is picked", async () => {
  const calls: StreamInput[] = [];
  const handler = await createHandler(async (input) => {
    calls.push(input);
    return new Response("ok");
  });

  await handler(
    makeRequest({
      messages: [userMessage([{ type: "text", text: "hi" }])],
    }),
    { params }
  );

  assert.equal(calls[0]?.model, null);
});

test("POST /api/flows/[id]/chat rejects a malformed model before starting a turn", async () => {
  let streamed = 0;
  const handler = await createHandler(async () => {
    streamed += 1;
    return new Response("ok");
  });

  const response = await handler(
    makeRequest({
      model: "  ",
      messages: [userMessage([{ type: "text", text: "hi" }])],
    }),
    { params }
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "model must be a model id",
  });
  assert.equal(streamed, 0);
});

test("POST /api/flows/[id]/chat rejects attachments outside the attachment policy", async () => {
  let streamed = 0;
  const handler = await createHandler(async () => {
    streamed += 1;
    return new Response("ok");
  });

  const response = await handler(
    makeRequest({
      model: "openai/gpt-5.2",
      messages: [
        userMessage([
          {
            type: "file",
            mediaType: "image/png",
            url: "https://example.test/s.png",
          },
        ]),
      ],
    }),
    { params }
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "Attachments must be uploaded as files.",
  });
  assert.equal(streamed, 0);
});

test("POST /api/flows/[id]/chat tells the user to fund their account when Mogplex's balance check fails", async () => {
  const { PLATFORM_AI_ACCESS_ERROR } = await import("@/lib/platform-access");
  const released: string[] = [];
  const handler = await createHandler(
    async () => {
      throw new Error(PLATFORM_AI_ACCESS_ERROR);
    },
    (claimId) => released.push(claimId)
  );

  const response = await handler(
    makeRequest({
      model: "openai/gpt-5.2",
      messages: [userMessage([{ type: "text", text: "hi" }])],
    }),
    { params }
  );

  assert.equal(response.status, 402);
  assert.deepEqual(await response.json(), {
    error: PLATFORM_AI_ACCESS_ERROR,
    code: "billing_balance_required",
  });
  assert.deepEqual(released, ["claim-1"]);
});

test("POST /api/flows/[id]/chat keeps upstream provider billing errors generic", async () => {
  const handler = await createHandler(async () => {
    throw new Error(
      "Insufficient funds: add credits to your account at vercel.com/billing"
    );
  });

  const response = await handler(
    makeRequest({
      model: "openai/gpt-5.2",
      messages: [userMessage([{ type: "text", text: "hi" }])],
    }),
    { params }
  );

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: "Failed to start flow assistant chat",
  });
});
