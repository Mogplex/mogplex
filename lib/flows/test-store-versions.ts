import { coerceGraph } from "@/lib/flows/graph";
import { getState } from "./test-store-state";
import { deepClone } from "./test-store-types";
import type { FlowVersionDetail, FlowVersionSummary } from "./version-summary";

/** Test-store twin of `listPublishedFlowVersions`: newest first. */
export async function listPublishedFlowVersions(
  flowId: string
): Promise<FlowVersionSummary[]> {
  return getState()
    .flowVersions.filter((version) => version.flow_id === flowId)
    .sort((a, b) => b.version_number - a.version_number)
    .map((version) => ({
      id: version.id,
      flow_id: version.flow_id,
      version_number: version.version_number,
      created_at: version.created_at,
    }));
}

/** Test-store twin of `getPublishedFlowVersion`. */
export async function getPublishedFlowVersion(
  flowId: string,
  versionId: string
): Promise<FlowVersionDetail | null> {
  const version = getState().flowVersions.find(
    (entry) => entry.flow_id === flowId && entry.id === versionId
  );
  if (!version) return null;
  return {
    id: version.id,
    flow_id: version.flow_id,
    version_number: version.version_number,
    graph: coerceGraph(deepClone(version.graph)),
    created_at: version.created_at,
  };
}
