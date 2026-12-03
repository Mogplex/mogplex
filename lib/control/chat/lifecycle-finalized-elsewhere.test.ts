import assert from "node:assert/strict";
import { afterEach, it as test, vi } from "vitest";
import {
  finalizeCancelledControlRun,
  finalizeFinishedControlRun,
} from "@/lib/control/chat/lifecycle";
import { createControlStepCheckpoint } from "@/lib/control/step-checkpoint";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildAiCall } from "@/tests/unit/helpers/sandbox-harness-route-fixtures";

type Row = Record<string, unknown>;

const restorers: Array<() => void> = [];

afterEach(() => {
  for (const restore of restorers.splice(0).reverse()) restore();
  vi.restoreAllMocks();
});

function replaceProperty(name: "from" | "then", value: unknown) {
  const descriptor = Object.getOwnPropertyDescriptor(supabaseAdmin, name);
  Object.defineProperty(supabaseAdmin, name, { configurable: true, value });
  restorers.push(() => {
    if (descriptor) Object.defineProperty(supabaseAdmin, name, descriptor);
    else Reflect.deleteProperty(supabaseAdmin, name);
  });
}

/**
 * One stored ai_calls row whose conditional updates honour `.eq()` and
 * `.in()` filters, like PostgREST. `failUsageWrite` rejects the write that targets a finalized
 * (cancelled or failed) row.
 */
function storeRow(row: Row, options: { failUsageWrite?: boolean } = {}) {
  const writes: Row[] = [];
  replaceProperty("then", undefined);
  replaceProperty("from", (table: string) => ({
    insert: (payload: Row) => ({
      select: () => ({ single: async () => ({ data: payload, error: null }) }),
    }),
    update: (payload: Row) => {
      assert.equal(table, "ai_calls");
      const filters: Array<[string, unknown[]]> = [];
      const query = {
        eq: (column: string, value: unknown) => {
          filters.push([column, [value]]);
          return query;
        },
        in: (column: string, values: unknown[]) => {
          filters.push([column, values]);
          return query;
        },
        select: () => query,
        maybeSingle: async () => {
          const targetsFinalized = filters.some(
            ([column, values]) =>
              column === "status" && values.includes("cancelled")
          );
          if (options.failUsageWrite && targetsFinalized)
            return { data: null, error: { message: "write failed" } };
          if (
            !filters.every(([column, values]) => values.includes(row[column]))
          )
            return { data: null, error: null };
          // JSON drops undefined keys, as the PostgREST client does.
          for (const [column, value] of Object.entries(payload))
            if (value !== undefined) row[column] = value;
          writes.push(payload);
          return { data: { ...row }, error: null };
        },
      };
      return query;
    },
  }));
  return writes;
}

const stepUsage = (generationId: string) => ({
  usage: {
    inputTokens: 10,
    outputTokens: 3,
    totalTokens: 13,
    inputTokenDetails: {
      noCacheTokens: 10,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    outputTokenDetails: { textTokens: 3, reasoningTokens: 0 },
  },
  providerMetadata: { gateway: { generationId } },
});

/** A worker that captured two generations while its row was already final. */
async function workerWithUsage() {
  const call = buildAiCall({ id: "control-call", status: "streaming" });
  const checkpoint = createControlStepCheckpoint(call);
  await checkpoint(stepUsage("gen_first"));
  await checkpoint(stepUsage("gen_second"));
  return {
    activeCall: call,
    userId: call.user_id,
    scope: { conversationId: null, repoId: null, missionId: null },
    limitClaimId: null,
    callStartedAt: call.started_at,
    steps: [{ toolCalls: [{ toolName: "web_search" }], toolResults: [{}] }],
  };
}

const finalizedRow = (status: "cancelled" | "failed"): Row => ({
  id: "control-call",
  status,
  control_state: status === "cancelled" ? "cancelled" : "active",
  input_tokens: null,
  output_tokens: null,
  gateway_generation_id: null,
  gateway_generation_ids: null,
});

const USAGE_COLUMNS = [
  "input_tokens",
  "output_tokens",
  "cache_read_input_tokens",
  "cache_creation_input_tokens",
  "reasoning_tokens",
  "gateway_generation_id",
  "gateway_generation_ids",
  "tool_calls_count",
];

test("Control keeps captured usage when the cancel route finalized the call first", async () => {
  const row = finalizedRow("cancelled");
  const writes = storeRow(row);
  await finalizeCancelledControlRun(await workerWithUsage());

  assert.equal(row.status, "cancelled");
  assert.deepEqual(row.gateway_generation_ids, ["gen_first", "gen_second"]);
  assert.equal(row.gateway_generation_id, "gen_first");
  assert.equal(row.input_tokens, 20);
  assert.equal(row.output_tokens, 6);
  assert.equal(row.tool_calls_count, 1);
  const usageWrite = Object.keys(writes.at(-1) ?? {}).sort();
  assert.deepEqual(usageWrite, [...USAGE_COLUMNS].sort());
});

test("Control adds the stream's final usage when the cancel route finalized first", async () => {
  const row = finalizedRow("cancelled");
  storeRow(row);
  await finalizeFinishedControlRun({
    ...(await workerWithUsage()),
    finishReason: "stop",
    totalUsage: { inputTokens: 50, outputTokens: 9 },
    providerMetadata: { gateway: { generationId: "gen_final" } },
  });

  assert.equal(row.status, "cancelled");
  assert.equal(row.input_tokens, 50);
  assert.deepEqual(row.gateway_generation_ids, [
    "gen_first",
    "gen_second",
    "gen_final",
  ]);
});

test("Control never erases generation ids the cancel route stored", async () => {
  const row: Row = {
    ...finalizedRow("cancelled"),
    gateway_generation_id: "gen_stored",
    gateway_generation_ids: ["gen_stored"],
  };
  storeRow(row);
  const input = await workerWithUsage();
  input.activeCall.gateway_generation_id = null;
  input.activeCall.gateway_generation_ids = null;
  await finalizeCancelledControlRun(input);

  assert.equal(row.input_tokens, 20);
  assert.equal(row.gateway_generation_id, "gen_stored");
  assert.deepEqual(row.gateway_generation_ids, ["gen_stored"]);
});

test("Control keeps captured usage when its stream ends after the cancel route", async () => {
  const row = finalizedRow("cancelled");
  storeRow(row);
  await finalizeFinishedControlRun({
    ...(await workerWithUsage()),
    finishReason: "stop",
  });

  assert.equal(
    row.status,
    "cancelled",
    "a cancelled call never becomes success"
  );
  assert.deepEqual(row.gateway_generation_ids, ["gen_first", "gen_second"]);
  assert.equal(row.input_tokens, 20);
});

test("Control keeps captured usage when the zombie reaper failed the call first", async () => {
  const row = finalizedRow("failed");
  storeRow(row);
  await finalizeFinishedControlRun({
    ...(await workerWithUsage()),
    finishReason: "stop",
  });

  assert.equal(row.status, "failed");
  assert.deepEqual(row.gateway_generation_ids, ["gen_first", "gen_second"]);
});

test("Control records cache-only usage and keeps a higher stored tool count", async () => {
  const row: Row = { ...finalizedRow("cancelled"), tool_calls_count: 3 };
  storeRow(row);
  const call = buildAiCall({ id: "control-call", status: "streaming" });
  call.cache_read_input_tokens = 7;
  await finalizeCancelledControlRun({
    activeCall: call,
    userId: call.user_id,
    scope: { conversationId: null, repoId: null, missionId: null },
    limitClaimId: null,
    callStartedAt: call.started_at,
    steps: [],
  });

  assert.equal(row.cache_read_input_tokens, 7);
  assert.equal(row.tool_calls_count, 3);
});

test("Control leaves a succeeded call alone", async () => {
  const row: Row = { ...finalizedRow("cancelled"), status: "success" };
  const writes = storeRow(row);
  await finalizeCancelledControlRun(await workerWithUsage());

  assert.equal(writes.length, 0);
  assert.equal(row.gateway_generation_ids, null);
});

test("a failed usage write leaves a cancelled Control call unchanged", async () => {
  const row = finalizedRow("cancelled");
  const before = { ...row };
  const writes = storeRow(row, { failUsageWrite: true });
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});

  await finalizeCancelledControlRun(await workerWithUsage());

  assert.equal(writes.length, 0);
  assert.deepEqual(row, before);
  assert.equal(logged.mock.calls.length, 1);
});
