import assert from "node:assert/strict";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import type { UIMessage } from "ai";
import type {
  StreamFlowAssistantChatDeps,
  StreamFlowAssistantChatInput,
} from "@/lib/flows/api-assistant-chat";

type DoStreamOptions = Parameters<
  Extract<
    NonNullable<
      NonNullable<
        ConstructorParameters<typeof MockLanguageModelV4>[0]
      >["doStream"]
    >,
    (...args: never[]) => unknown
  >
>[0];
type ResolverCall = { userId: string; modelId: string; teamId: unknown };
type TelemetryRecord = Parameters<
  StreamFlowAssistantChatDeps["recordAiCallTelemetry"]
>[0];

async function loadModule() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("@/lib/flows/api-assistant-chat");
}

const PNG_DATA_URL = `data:image/png;base64,${Buffer.from("png-bytes").toString("base64")}`;
const TEXT_DATA_URL = `data:text/plain;base64,${Buffer.from("notes").toString("base64")}`;

const userMessage: UIMessage = {
  id: "user-1",
  role: "user",
  parts: [
    { type: "text", text: "Post the failure screenshot to #ops" },
    {
      type: "file",
      mediaType: "image/png",
      filename: "pasted.png",
      url: PNG_DATA_URL,
    },
    {
      type: "file",
      mediaType: "text/plain",
      filename: "notes.txt",
      url: TEXT_DATA_URL,
    },
  ],
};

/** A provider that answers in prose and remembers the prompt it was given. */
function createProvider() {
  const prompts: DoStreamOptions["prompt"][] = [];
  const model = new MockLanguageModelV4({
    doStream: async (options) => {
      prompts.push(options.prompt);
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({ type: "text-start", id: "t" });
            controller.enqueue({ type: "text-delta", id: "t", delta: "Done." });
            controller.enqueue({ type: "text-end", id: "t" });
            controller.enqueue({
              type: "finish",
              finishReason: { unified: "stop", raw: "stop" },
              usage: {
                inputTokens: {
                  total: 12,
                  noCache: 12,
                  cacheRead: 0,
                  cacheWrite: 0,
                },
                outputTokens: { total: 3, text: 3, reasoning: 0 },
              },
            });
            controller.close();
          },
        }),
      };
    },
  });
  return { model, prompts };
}

function createDeps(overrides: Partial<StreamFlowAssistantChatDeps> = {}) {
  const provider = createProvider();
  const resolverCalls: ResolverCall[] = [];
  const defaultModelRequests: Array<string | null | undefined> = [];
  const telemetry: TelemetryRecord[] = [];
  let markRecorded: () => void = () => undefined;
  const recorded = new Promise<void>((resolve) => {
    markRecorded = resolve;
  });
  const deps: Partial<StreamFlowAssistantChatDeps> = {
    isTestMode: () => false,
    loadOwnedFlow: async () => ({ name: "PR reviewer" }),
    loadAgents: async () => [],
    listUsableModelIds: async () => ["openai/gpt-5.2"],
    resolveModelId: async (_userId, requested) => {
      defaultModelRequests.push(requested);
      return requested ?? "minimax/minimax-m2.7";
    },
    resolveUserLanguageModel: async (userId, modelId, options) => {
      resolverCalls.push({ userId, modelId, teamId: options?.teamId });
      return { model: provider.model };
    },
    recordAiCallTelemetry: async (input) => {
      telemetry.push(input);
      markRecorded();
    },
    ...overrides,
  };
  return {
    deps,
    prompts: provider.prompts,
    resolverCalls,
    defaultModelRequests,
    telemetry,
    recorded,
  };
}

function input(
  overrides: Partial<StreamFlowAssistantChatInput> = {}
): StreamFlowAssistantChatInput {
  return {
    userId: "user-1",
    flowId: "flow-1",
    teamId: "team-1",
    model: "openai/gpt-5.2",
    messages: [userMessage],
    ...overrides,
  };
}

test("flow assistant chat runs the turn on the model the user picked and bills it to them", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const harness = createDeps();
  const stream = createStreamFlowAssistantChat(harness.deps);

  const response = await stream(input());
  await response.text();
  await harness.recorded;

  assert.deepEqual(harness.resolverCalls, [
    { userId: "user-1", modelId: "openai/gpt-5.2", teamId: "team-1" },
  ]);
  assert.equal(harness.telemetry.length, 1);
  const [call] = harness.telemetry;
  // The ai_calls row cost reconciliation debits: this user, this team, this model.
  assert.equal(call?.userId, "user-1");
  assert.equal(call?.model, "openai/gpt-5.2");
  assert.equal(call?.metadata.team_id, "team-1");
  assert.equal(call?.metadata.surface, "flow_assistant");
  assert.equal(call?.usage.inputTokens, 12);
  assert.equal(call?.status, "success");
});

test("flow assistant chat gives the model attachments as file parts, images included", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const harness = createDeps();
  const stream = createStreamFlowAssistantChat(harness.deps);

  await (await stream(input())).text();

  const user = harness.prompts[0]?.find((message) => message.role === "user");
  assert.ok(user && Array.isArray(user.content));
  const files = user.content.filter((part) => part.type === "file");
  assert.deepEqual(
    files.map((part) => [part.mediaType, part.filename]),
    [
      ["image/png", "pasted.png"],
      ["text/plain", "notes.txt"],
    ]
  );
  // SDK 7 carries inline file content as tagged base64 data.
  assert.deepEqual(files[0]?.data, {
    type: "data",
    data: Buffer.from("png-bytes").toString("base64"),
  });
});

test("flow assistant chat runs the user's own default when no model is picked", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const harness = createDeps();
  const stream = createStreamFlowAssistantChat(harness.deps);

  await (await stream(input({ model: null }))).text();
  await harness.recorded;

  assert.deepEqual(harness.defaultModelRequests, [null]);
  assert.equal(harness.resolverCalls[0]?.modelId, "minimax/minimax-m2.7");
  assert.equal(harness.telemetry[0]?.model, "minimax/minimax-m2.7");
});

test("flow assistant chat fails when the user cannot pay instead of falling back to another model", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const { PLATFORM_AI_ACCESS_ERROR } = await import("@/lib/platform-access");
  const resolverCalls: string[] = [];
  const harness = createDeps({
    resolveUserLanguageModel: async (_userId, modelId) => {
      resolverCalls.push(modelId);
      throw new Error(PLATFORM_AI_ACCESS_ERROR);
    },
  });
  const stream = createStreamFlowAssistantChat(harness.deps);

  await assert.rejects(stream(input()), { message: PLATFORM_AI_ACCESS_ERROR });

  assert.deepEqual(resolverCalls, ["openai/gpt-5.2"]);
  assert.equal(harness.prompts.length, 0);
  assert.equal(harness.telemetry.length, 0);
});

test("reading the canvas streams the answer without a patch", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const harness = createDeps();
  const graph = { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } };
  const response = await createStreamFlowAssistantChat(harness.deps)(
    input({
      messages: [
        {
          role: "user",
          parts: [{ type: "text", text: "Why is this failing?" }],
        },
        {
          role: "assistant",
          parts: [
            {
              type: "tool-getGraphState",
              toolCallId: "inspect",
              state: "output-available",
              input: {},
              output: { graph },
            },
          ],
        },
      ],
    })
  );
  const body = await response.text();
  assert.match(body, /Done\./);
  assert.doesNotMatch(body, /data-flowAssistantResult/);
});

test("an approved pending proposal streams one apply action without another graph or model turn", async () => {
  const { createStreamFlowAssistantChat } = await loadModule();
  const { createDefaultFlowGraph } = await import("@/lib/flows/graph");
  const direction = "Go ahead with that change.";
  let calls = 0;
  const model = new MockLanguageModelV4({
    doStream: async () => {
      assert.equal(++calls, 1);
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({
              type: "tool-call",
              toolName: "applyToDraft",
              toolCallId: "apply",
              input: JSON.stringify({
                direction,
                summary: "Use the reviewed trigger.",
              }),
            });
            controller.enqueue({
              type: "finish",
              finishReason: { unified: "tool-calls", raw: "tool_calls" },
              usage: {
                inputTokens: {
                  total: 12,
                  noCache: 12,
                  cacheRead: 0,
                  cacheWrite: 0,
                },
                outputTokens: { total: 5, text: 5, reasoning: 0 },
              },
            });
            controller.close();
          },
        }),
      };
    },
  });
  const graph = createDefaultFlowGraph({
    event: "pr_opened",
    agentId: "reviewer",
  });
  const { deps } = createDeps({
    resolveUserLanguageModel: async () => ({ model }),
  });
  const response = await createStreamFlowAssistantChat(deps)(
    input({
      messages: [
        { role: "user", parts: [{ type: "text", text: direction }] },
        {
          role: "assistant",
          parts: [
            {
              type: "tool-getGraphState",
              toolCallId: "inspect",
              state: "output-available",
              input: {},
              output: { graph, source: "proposal" },
            },
          ],
        },
      ],
    })
  );
  const payloads = (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)));
  const decisions = payloads.filter(
    (chunk) => chunk.type === "data-flowAssistantResult"
  );
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].data.action, "apply");
  assert.equal(decisions[0].data.valid, true);
  assert.equal(decisions[0].data.graph, null);
});
