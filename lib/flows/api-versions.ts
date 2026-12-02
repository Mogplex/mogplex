import {
  getPublishedFlowVersion as getPublishedFlowVersionProd,
  listPublishedFlowVersions as listPublishedFlowVersionsProd,
} from "@/lib/flows/server-version";
import { isFlowsE2ETestMode } from "@/lib/flows/test-store";
import {
  getPublishedFlowVersion as getPublishedFlowVersionTest,
  listPublishedFlowVersions as listPublishedFlowVersionsTest,
} from "@/lib/flows/test-store-versions";
import type {
  FlowVersionDetail,
  FlowVersionSummary,
} from "@/lib/flows/version-summary";

export async function listPublishedFlowVersions(
  flowId: string
): Promise<FlowVersionSummary[]> {
  if (isFlowsE2ETestMode()) return listPublishedFlowVersionsTest(flowId);
  return listPublishedFlowVersionsProd(flowId);
}

export async function getPublishedFlowVersion(
  flowId: string,
  versionId: string
): Promise<FlowVersionDetail | null> {
  if (isFlowsE2ETestMode())
    return getPublishedFlowVersionTest(flowId, versionId);
  return getPublishedFlowVersionProd(flowId, versionId);
}
