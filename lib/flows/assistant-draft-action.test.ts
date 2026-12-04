import { expect, it } from "vitest";
import { createDefaultFlowGraph, coerceGraph } from "./graph";
import { createDraftAction } from "./assistant-draft-action";

const direction = "Yes, use the second option.";
const base = coerceGraph(
  createDefaultFlowGraph({ event: "pr_opened", agentId: "reviewer" })
);
function setup(graph = base, hydrated = true, message = direction) {
  const action = createDraftAction(
    [{ role: "user", parts: [{ type: "text", text: message }] }],
    hydrated ? base : null,
    () => ({ graph, hydrated, done: false, summary: null })
  );
  return {
    decision: action.decision,
    apply: (quote = direction) =>
      action.tool.execute!(
        { direction: quote, summary: "Add the agreed review." },
        { toolCallId: "apply", messages: [], context: {} }
      ),
  };
}

it("uses the agreed change for a directed edit", async () => {
  const graph = structuredClone(base);
  graph.nodes[0].data.label = "Review opened";
  const action = setup(graph);
  expect(action.decision()).toBeNull();
  expect(await action.apply()).toEqual({ ok: true });
  expect(action.decision()).toMatchObject({
    action: "apply",
    graph,
    valid: true,
  });
});

it("can apply the pending proposal without rebuilding it", async () => {
  const action = setup();
  await action.apply();
  expect(action.decision()).toMatchObject({ action: "apply", graph: null });
});

it("accepts the complete direction when the model reflows whitespace", async () => {
  const action = setup(base, true, "Yes,\n use the\tsecond option.");
  expect(await action.apply(" Yes, use  the second option. ")).toEqual({
    ok: true,
  });
  expect(action.decision()?.action).toBe("apply");
});

it("rejects a partial quote, a missing snapshot, and an invalid graph", async () => {
  const partial = setup();
  expect(await partial.apply("Yes")).toHaveProperty("error");
  expect(partial.decision()).toBeNull();
  for (const action of [setup(base, false), setup({ ...base, edges: [] })]) {
    expect(await action.apply()).toHaveProperty("error");
    expect(action.decision()).toBeNull();
  }
});
