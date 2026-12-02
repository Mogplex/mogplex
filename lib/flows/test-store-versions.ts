import { coerceGraph } from "@/lib/flows/graph";
import { getState } from "./test-store-state";
import { deepClone } from "./test-store-types";

/** Test-store twin of `listPublishedFlowVersions`: newest first. */
export async function listPublishedFlowVersions(flowId: string) {
  return getState()
    .flowVersions.filter((version) => version.flow_id === flowId)
    .sort((a, b) => b.version_number - a.version_number)
    .map((version) => ({
      id: version.id,
      flow_id: version.flow_id,
      version_number: version.version_number,
      graph: coerceGraph(deepClone(version.graph)),
      created_at: version.created_at,
    }));
}
