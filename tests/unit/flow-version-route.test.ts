import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultFlowGraph } from "../../lib/flows/graph";
import type { FlowVersionDetail } from "../../lib/flows/version-summary";

async function loadFlowVersionRoute() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("../../app/api/flows/[id]/versions/[versionId]/route");
}

const request = new Request(
  "http://localhost/api/flows/flow-1/versions/version-1"
);
const params = Promise.resolve({ id: "flow-1", versionId: "version-1" });
const graph = createDefaultFlowGraph({
  agentId: "agent-1",
  agentName: "Agent",
});
const versionOne: FlowVersionDetail = {
  id: "version-1",
  flow_id: "flow-1",
  version_number: 1,
  graph,
  created_at: "2026-12-01T10:00:00.000Z",
};

test("GET /api/flows/[id]/versions/[versionId] should return one owned version with its graph", async () => {
  const { createFlowVersionGetHandler } = await loadFlowVersionRoute();
  const asked: string[] = [];
  const handler = createFlowVersionGetHandler({
    requireUserId: async () => "user-1",
    loadOwnedFlow: (async (userId: string, flowId: string) =>
      userId === "user-1" && flowId === "flow-1"
        ? { id: "flow-1" }
        : null) as never,
    getPublishedFlowVersion: async (flowId, versionId) => {
      asked.push(`${flowId}/${versionId}`);
      return versionOne;
    },
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.version.version_number, 1);
  assert.deepEqual(body.version.graph.nodes, graph.nodes);
  assert.deepEqual(asked, ["flow-1/version-1"]);
});

test("GET /api/flows/[id]/versions/[versionId] should 404 a version the flow does not have", async () => {
  const { createFlowVersionGetHandler } = await loadFlowVersionRoute();
  const handler = createFlowVersionGetHandler({
    requireUserId: async () => "user-1",
    loadOwnedFlow: (async () => ({ id: "flow-1" })) as never,
    getPublishedFlowVersion: async () => null,
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Version not found" });
});

test("GET /api/flows/[id]/versions/[versionId] should 404 a flow the caller does not own without reading the version", async () => {
  const { createFlowVersionGetHandler } = await loadFlowVersionRoute();
  let read = 0;
  const handler = createFlowVersionGetHandler({
    requireUserId: async () => "user-2",
    loadOwnedFlow: (async () => null) as never,
    getPublishedFlowVersion: async () => {
      read += 1;
      return versionOne;
    },
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Flow not found" });
  assert.equal(read, 0);
});
