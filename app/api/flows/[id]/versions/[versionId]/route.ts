import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import { loadOwnedFlow } from "@/lib/flows/api";
import { getPublishedFlowVersion } from "@/lib/flows/api-versions";
import {
  getFlowServiceErrorStatus,
  isFlowServiceError,
} from "@/lib/flows/errors";
import type { FlowVersionResponse } from "@/lib/flows/version-summary";

type FlowVersionRouteDeps = {
  requireUserId: typeof requireUserId;
  loadOwnedFlow: typeof loadOwnedFlow;
  getPublishedFlowVersion: typeof getPublishedFlowVersion;
};

/** One published version with its graph, for the versions menu's diff. */
export function createFlowVersionGetHandler(
  overrides: Partial<FlowVersionRouteDeps> = {}
) {
  const deps: FlowVersionRouteDeps = {
    requireUserId,
    loadOwnedFlow,
    getPublishedFlowVersion,
    ...overrides,
  };

  return async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string; versionId: string }> }
  ) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;

    const { id, versionId } = await params;
    const flow = await deps.loadOwnedFlow(userId, id);
    if (!flow) {
      return NextResponse.json({ error: "Flow not found" }, { status: 404 });
    }

    try {
      const version = await deps.getPublishedFlowVersion(flow.id, versionId);
      if (!version) {
        return NextResponse.json(
          { error: "Version not found" },
          { status: 404 }
        );
      }
      const body: FlowVersionResponse = { version };
      return NextResponse.json(body);
    } catch (error) {
      console.error("[flow-version]", error);
      if (isFlowServiceError(error)) {
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: getFlowServiceErrorStatus(error) }
        );
      }
      return NextResponse.json(
        { error: "Could not load the version" },
        { status: 500 }
      );
    }
  };
}

export const GET = createFlowVersionGetHandler();
