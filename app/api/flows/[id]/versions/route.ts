import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import { loadOwnedFlow } from "@/lib/flows/api";
import { listPublishedFlowVersions } from "@/lib/flows/api-versions";
import {
  getFlowServiceErrorStatus,
  isFlowServiceError,
} from "@/lib/flows/errors";
import type { FlowVersionsResponse } from "@/lib/flows/version-summary";

type FlowVersionsRouteDeps = {
  requireUserId: typeof requireUserId;
  loadOwnedFlow: typeof loadOwnedFlow;
  listPublishedFlowVersions: typeof listPublishedFlowVersions;
};

/** Lists an automation's published versions for the editor's versions menu. */
export function createFlowVersionsGetHandler(
  overrides: Partial<FlowVersionsRouteDeps> = {}
) {
  const deps: FlowVersionsRouteDeps = {
    requireUserId,
    loadOwnedFlow,
    listPublishedFlowVersions,
    ...overrides,
  };

  return async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
  ) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;

    const { id } = await params;
    const flow = await deps.loadOwnedFlow(userId, id);
    if (!flow) {
      return NextResponse.json({ error: "Flow not found" }, { status: 404 });
    }

    try {
      const body: FlowVersionsResponse = {
        versions: await deps.listPublishedFlowVersions(flow.id),
        published_version_id: flow.published_version_id ?? null,
      };
      return NextResponse.json(body);
    } catch (error) {
      console.error("[flow-versions]", error);
      if (isFlowServiceError(error)) {
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: getFlowServiceErrorStatus(error) }
        );
      }
      return NextResponse.json(
        { error: "Could not load versions" },
        { status: 500 }
      );
    }
  };
}

export const GET = createFlowVersionsGetHandler();
