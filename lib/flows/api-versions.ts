import { listPublishedFlowVersions as listPublishedFlowVersionsProd } from "@/lib/flows/server-version";
import { isFlowsE2ETestMode } from "@/lib/flows/test-store";
import { listPublishedFlowVersions as listPublishedFlowVersionsTest } from "@/lib/flows/test-store-versions";
import type { FlowVersionSummary } from "@/lib/flows/version-summary";

export async function listPublishedFlowVersions(
  flowId: string
): Promise<FlowVersionSummary[]> {
  if (isFlowsE2ETestMode()) return listPublishedFlowVersionsTest(flowId);
  return listPublishedFlowVersionsProd(flowId);
}
