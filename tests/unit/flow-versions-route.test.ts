import assert from "node:assert/strict";
import test from "node:test";
import { NextResponse } from "next/server";
import { createDefaultFlowGraph } from "../../lib/flows/graph";
import { FlowServiceError } from "../../lib/flows/errors";
import type { FlowVersionSummary } from "../../lib/flows/version-summary";

async function loadFlowVersionsRoute() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("../../app/api/flows/[id]/versions/route");
}

const request = new Request("http://localhost/api/flows/flow-1/versions");
const params = Promise.resolve({ id: "flow-1" });
const graph = createDefaultFlowGraph({
  agentId: "agent-1",
  agentName: "Agent",
});

function version(versionNumber: number): FlowVersionSummary {
  return {
    id: `version-${versionNumber}`,
    flow_id: "flow-1",
    version_number: versionNumber,
    graph,
    created_at: `2026-12-0${versionNumber}T10:00:00.000Z`,
  };
}

test("GET /api/flows/[id]/versions should list the owned flow's published versions", async () => {
  const { createFlowVersionsGetHandler } = await loadFlowVersionsRoute();
  const listedFor: string[] = [];
  const handler = createFlowVersionsGetHandler({
    requireUserId: async () => "user-1",
    loadOwnedFlow: (async (userId: string, flowId: string) =>
      userId === "user-1" && flowId === "flow-1"
        ? { id: "flow-1", published_version_id: "version-2" }
        : null) as never,
    listPublishedFlowVersions: async (flowId) => {
      listedFor.push(flowId);
      return [version(2), version(1)];
    },
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(
    body.versions.map((entry: FlowVersionSummary) => entry.version_number),
    [2, 1]
  );
  assert.equal(body.published_version_id, "version-2");
  assert.deepEqual(body.versions[0].graph.nodes, graph.nodes);
  assert.deepEqual(listedFor, ["flow-1"]);
});

test("GET /api/flows/[id]/versions should return the auth failure without reading versions", async () => {
  const { createFlowVersionsGetHandler } = await loadFlowVersionsRoute();
  let listed = 0;
  const handler = createFlowVersionsGetHandler({
    requireUserId: async () =>
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    loadOwnedFlow: (async () => ({ id: "flow-1" })) as never,
    listPublishedFlowVersions: async () => {
      listed += 1;
      return [];
    },
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 401);
  assert.equal(listed, 0);
});

test("GET /api/flows/[id]/versions should 404 for a flow the caller does not own", async () => {
  const { createFlowVersionsGetHandler } = await loadFlowVersionsRoute();
  let listed = 0;
  const handler = createFlowVersionsGetHandler({
    requireUserId: async () => "user-2",
    loadOwnedFlow: (async () => null) as never,
    listPublishedFlowVersions: async () => {
      listed += 1;
      return [version(1)];
    },
  });

  const response = await handler(request, { params });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Flow not found" });
  assert.equal(listed, 0);
});

test("GET /api/flows/[id]/versions should report a storage failure with its service status", async () => {
  const { createFlowVersionsGetHandler } = await loadFlowVersionsRoute();
  const handler = createFlowVersionsGetHandler({
    requireUserId: async () => "user-1",
    loadOwnedFlow: (async () => ({ id: "flow-1" })) as never,
    listPublishedFlowVersions: async () => {
      throw new FlowServiceError(
        "FLOW_STORAGE_FAILED",
        "Could not read workflow versions."
      );
    },
  });

  const response = await handler(request, { params });

  assert.ok(response.status >= 500);
  assert.deepEqual(await response.json(), {
    error: "Could not read workflow versions.",
    code: "FLOW_STORAGE_FAILED",
  });
});
