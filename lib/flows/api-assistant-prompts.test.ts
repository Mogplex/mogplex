import { expect, it } from "vitest";
import { buildFlowAssistantResultData } from "./api-assistant-prompts";
import { coerceGraph, createDefaultFlowGraph } from "./graph";

it("only proposes changes that accepting a patch can apply", () => {
  const base = coerceGraph(createDefaultFlowGraph());
  const next = structuredClone(base);
  const working = {
    graph: next,
    hydrated: true,
    done: true,
    summary: "Reviewed.",
  };
  next.nodes[0].position.x += 100;
  for (const edge of next.edges) {
    edge.id = "renamed";
  }
  expect(buildFlowAssistantResultData(working, base).graph).toBeNull();
  next.nodes[0].data.label = "When a review starts";
  expect(
    buildFlowAssistantResultData(working, base).graph?.nodes[0].data.label
  ).toBe("When a review starts");
  next.nodes[0].data.label = base.nodes[0].data.label;
  expect(buildFlowAssistantResultData(working, base).graph).toBeNull();
});
