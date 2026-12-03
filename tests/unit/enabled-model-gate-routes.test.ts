import assert from "node:assert/strict";
import test from "node:test";
import type { UserEnabledModelSettings } from "@/lib/models/default-model";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const DISABLED = "openai/gpt-5.2";
const EXPECTED_BODY = {
  error: `${DISABLED} is not enabled in your models. Enable it in Models → Catalog, or pick another model.`,
  code: "model_not_enabled",
};

/** The real gate over a settings fixture where only Claude is enabled. */
async function gate() {
  const { createResolveEnabledModelId } =
    await import("@/lib/models/enabled-model-gate");
  const settings: UserEnabledModelSettings = {
    enabledModelIds: new Set(["anthropic/claude-sonnet-4.6"]),
    defaultModelId: "anthropic/claude-sonnet-4.6",
  };
  return createResolveEnabledModelId({ loadSettings: async () => settings });
}

function userMessages(text = "Fix the flaky test") {
  return [{ id: "u", role: "user", parts: [{ type: "text", text }] }];
}

test("POST /api/chat should reject a model the user has not enabled with 403 before claiming a chat slot", async () => {
  const { createChatPostHandler } = await import("@/app/api/chat/route");
  let limitChecks = 0;
  const handler = createChatPostHandler({
    requireUserId: async () => "user-1",
    resolveChatSessionContext: async (_request, _userId, body) => body,
    resolveModelId: await gate(),
    enforceChatLimits: async () => {
      limitChecks += 1;
      return { allowed: true, claimId: "claim-1" };
    },
  });

  const response = await handler(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: DISABLED,
        messages: [{ role: "user", content: "hello" }],
      }),
    })
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), EXPECTED_BODY);
  assert.equal(limitChecks, 0);
});

test("POST /api/chat should return a generic 500 when model settings cannot be read", async () => {
  const { createChatPostHandler } = await import("@/app/api/chat/route");
  const { createResolveEnabledModelId } =
    await import("@/lib/models/enabled-model-gate");
  const handler = createChatPostHandler({
    requireUserId: async () => "user-1",
    resolveChatSessionContext: async (_request, _userId, body) => body,
    resolveModelId: createResolveEnabledModelId({
      loadSettings: async () => {
        throw new Error('relation "ai_models" does not exist');
      },
    }),
  });

  const response = await handler(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    })
  );

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: "Could not load your model settings. Try again.",
  });
});

test("POST /api/control/chat should reject a model the user has not enabled with 403 before any admission", async () => {
  const { runAuthorizedControlChat } =
    await import("@/lib/control/chat/authorized-request");
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const touched: string[] = [];
  const originals = Object.fromEntries(
    ["from", "rpc"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(supabaseAdmin, key),
    ])
  );
  for (const key of ["from", "rpc"])
    Object.defineProperty(supabaseAdmin, key, {
      configurable: true,
      value: (name: string) => {
        touched.push(`${key}:${name}`);
        throw new Error(`Unexpected database access: ${key} ${name}`);
      },
    });
  try {
    const response = await runAuthorizedControlChat(
      new Request("http://localhost/api/control/chat", {
        method: "POST",
        body: JSON.stringify({
          model: DISABLED,
          enableTools: false,
          messages: userMessages(),
        }),
      }),
      "user-1",
      { onCompletion: () => undefined, resolveModelId: await gate() }
    );

    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), EXPECTED_BODY);
    assert.deepEqual(touched, [], "no limit claim or ai_call is created");
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(supabaseAdmin, key, descriptor);
      else Reflect.deleteProperty(supabaseAdmin, key);
    }
  }
});

test("POST /api/flows/[id]/chat should reject a model the user has not enabled with 403 and release its claim", async () => {
  const { loadFlowAssistantChatRoute, makeRequest, params, noopRecord } =
    await import("./helpers/flow-assistant-chat-route-fixtures");
  const { createFlowAssistantChatPostHandler } =
    await loadFlowAssistantChatRoute();
  const { createStreamFlowAssistantChat } =
    await import("@/lib/flows/api-assistant-chat");
  const resolveEnabled = await gate();
  let resolverCalls = 0;
  const released: string[] = [];
  const handler = createFlowAssistantChatPostHandler({
    requireUserId: async () => "user-1",
    resolveActiveTeamCapabilities: (async () => ({
      ok: true,
      teamId: null,
      capabilities: new Set(["models.*"]),
    })) as never,
    enforceChatLimits: (async () => ({
      allowed: true,
      claimId: "claim-1",
    })) as never,
    releaseLimitClaim: (async (input: { claimId: string }) => {
      released.push(input.claimId);
      return true;
    }) as never,
    recordLimitDecision: noopRecord,
    streamFlowAssistantChat: createStreamFlowAssistantChat({
      isTestMode: () => false,
      loadOwnedFlow: async () => ({ name: "PR reviewer" }),
      loadAgents: async () => [],
      resolveModelId: (userId, requested) =>
        resolveEnabled(userId, requested, "control"),
      resolveUserLanguageModel: async () => {
        resolverCalls += 1;
        throw new Error("A rejected model must never reach the resolver");
      },
    }),
  });

  const response = await handler(
    makeRequest({ model: DISABLED, messages: userMessages() }),
    { params }
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), EXPECTED_BODY);
  assert.equal(resolverCalls, 0);
  assert.deepEqual(released, ["claim-1"]);
});

test("POST /api/flows/[id]/assistant should reject a model the user has not enabled with 403", async () => {
  const { createFlowAssistantPostHandler } =
    await import("@/app/api/flows/[id]/assistant/route");
  const { ModelNotEnabledError } =
    await import("@/lib/models/model-not-enabled");
  const handler = createFlowAssistantPostHandler({
    requireUserId: async () => "user-1",
    loadOwnedFlow: (async () => ({
      id: "flow-1",
      draft_graph: { nodes: [], edges: [] },
    })) as never,
    resolveActiveTeamCapabilities: (async () => ({
      ok: true,
      teamId: null,
      capabilities: new Set(["models.*"]),
    })) as never,
    generateFlowAssistantSuggestion: async (input) => {
      throw new ModelNotEnabledError(input.model ?? null);
    },
  });

  const response = await handler(
    new Request("http://localhost/api/flows/flow-1/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Add a Slack step", model: DISABLED }),
    }),
    { params: Promise.resolve({ id: "flow-1" }) }
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), EXPECTED_BODY);
});

test("pinned-model surfaces should not consult the enabled list", async () => {
  const { resolveChatModelId } = await import("@/lib/agents/run-chat");
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const original = Object.getOwnPropertyDescriptor(supabaseAdmin, "from");
  const reads: string[] = [];
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: (table: string) => {
      reads.push(table);
      throw new Error(`Unexpected read: ${table}`);
    },
  });
  try {
    // Slack and the public API run through resolveChatModelId with a pinned
    // model; it must reach the resolver unchanged, enabled or not.
    assert.equal(
      await resolveChatModelId("user-1", DISABLED, "slack"),
      DISABLED
    );
    assert.equal(
      await resolveChatModelId("user-1", DISABLED, "chat"),
      DISABLED
    );
    assert.deepEqual(reads, []);
  } finally {
    if (original) Object.defineProperty(supabaseAdmin, "from", original);
    else Reflect.deleteProperty(supabaseAdmin, "from");
  }
});

/**
 * Production wiring: each surface's default dependencies read the user's
 * switches from the database. Only the three settings reads are answered;
 * GPT-5.2 is turned off there.
 */
async function withModelSettingsDatabase(run: () => Promise<void>) {
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const originals = Object.fromEntries(
    ["from", "rpc"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(supabaseAdmin, key),
    ])
  );
  const rows: Record<string, unknown> = {
    ai_models: [
      { id: DISABLED, provider: "openai", name: "GPT-5.2", is_available: true },
      {
        id: "anthropic/claude-sonnet-4.6",
        provider: "anthropic",
        name: "Claude Sonnet 4.6",
        is_available: true,
      },
    ],
    user_model_preferences: [{ model_id: DISABLED, is_enabled: false }],
    profiles: { auto_enable_new_models: true, default_model: null },
  };
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: (table: string) => {
      if (!(table in rows)) throw new Error(`Unexpected read: ${table}`);
      const result = Promise.resolve({ data: rows[table], error: null });
      const query = {
        select: () => query,
        eq: () => query,
        single: () => result,
        then: result.then.bind(result),
      };
      return query;
    },
  });
  Object.defineProperty(supabaseAdmin, "rpc", {
    configurable: true,
    value: (name: string) => {
      throw new Error(`Unexpected RPC: ${name}`);
    },
  });
  try {
    await run();
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(supabaseAdmin, key, descriptor);
      else Reflect.deleteProperty(supabaseAdmin, key);
    }
  }
}

test("each interactive surface should hold requests to the user's saved switches by default", async () => {
  const { createChatPostHandler } = await import("@/app/api/chat/route");
  const { runAuthorizedControlChat } =
    await import("@/lib/control/chat/authorized-request");
  const { resolveFlowAssistantModelId } =
    await import("@/lib/flows/assistant-model");
  const { isModelNotEnabledError } =
    await import("@/lib/models/model-not-enabled");

  await withModelSettingsDatabase(async () => {
    const chat = await createChatPostHandler({
      requireUserId: async () => "user-1",
      resolveChatSessionContext: async (_request, _userId, body) => body,
    })(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: DISABLED,
          messages: [{ role: "user", content: "hello" }],
        }),
      })
    );
    assert.equal(chat.status, 403);
    assert.deepEqual(await chat.json(), EXPECTED_BODY);

    const control = await runAuthorizedControlChat(
      new Request("http://localhost/api/control/chat", {
        method: "POST",
        body: JSON.stringify({ model: DISABLED, messages: userMessages() }),
      }),
      "user-1",
      { onCompletion: () => undefined }
    );
    assert.equal(control.status, 403);
    assert.deepEqual(await control.json(), EXPECTED_BODY);

    await assert.rejects(
      resolveFlowAssistantModelId("user-1", DISABLED),
      isModelNotEnabledError
    );
    assert.equal(
      await resolveFlowAssistantModelId("user-1", null),
      "anthropic/claude-sonnet-4.6"
    );
  });
});

// For a saved conversation or session the server owns the model: the context
// resolver replaces the request's model with the saved one, which is what the
// composer shows. The gate must judge that model, and the rejection must name
// it, even when the request carried an enabled id.
const ENABLED = "anthropic/claude-sonnet-4.6";

test("POST /api/chat should judge a conversation's saved model, not the id the request carried", async () => {
  const { createChatPostHandler } = await import("@/app/api/chat/route");
  let limitChecks = 0;
  const handler = createChatPostHandler({
    requireUserId: async () => "user-1",
    resolveChatSessionContext: async (_request, _userId, body) => ({
      ...body,
      model: DISABLED,
    }),
    resolveModelId: await gate(),
    enforceChatLimits: async () => {
      limitChecks += 1;
      return { allowed: true, claimId: "claim-1" };
    },
  });

  const response = await handler(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: "conversation-1",
        model: ENABLED,
        messages: [{ role: "user", content: "hello" }],
      }),
    })
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), EXPECTED_BODY);
  assert.equal(limitChecks, 0);
});

test("POST /api/control/chat should judge a session's saved model, not the id the request carried", async () => {
  const { runAuthorizedControlChat } =
    await import("@/lib/control/chat/authorized-request");
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const originals = Object.fromEntries(
    ["from", "rpc"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(supabaseAdmin, key),
    ])
  );
  const touched: string[] = [];
  Object.defineProperty(supabaseAdmin, "from", {
    configurable: true,
    value: (table: string) => {
      touched.push(table);
      if (table !== "control_sessions")
        throw new Error(`Unexpected read: ${table}`);
      const session = {
        id: "session-1",
        user_id: "user-1",
        title: "Saved on a model later turned off",
        repo_id: null,
        model_id: DISABLED,
        external_run_id: null,
        control_mode: null,
        plan: null,
      };
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: session, error: null }),
      };
      return query;
    },
  });
  Object.defineProperty(supabaseAdmin, "rpc", {
    configurable: true,
    value: (name: string) => {
      throw new Error(`Unexpected RPC: ${name}`);
    },
  });
  try {
    const response = await runAuthorizedControlChat(
      new Request("http://localhost/api/control/chat", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "session-1",
          model: ENABLED,
          messages: userMessages(),
        }),
      }),
      "user-1",
      { onCompletion: () => undefined, resolveModelId: await gate() }
    );

    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), EXPECTED_BODY);
    assert.deepEqual(touched, ["control_sessions"]);
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(supabaseAdmin, key, descriptor);
      else Reflect.deleteProperty(supabaseAdmin, key);
    }
  }
});
