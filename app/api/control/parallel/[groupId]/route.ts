import { requireUserId } from "@/lib/auth";
import { isUuid } from "@/lib/uuid";
import { summarizeParallelGroup } from "@/lib/control/parallel-summary";
import { loadParallelGroupRows } from "@/lib/control/parallel-runs-store";

export const dynamic = "force-dynamic";

const defaults = { requireUserId, loadRows: loadParallelGroupRows };

/**
 * Compare data for one parallel group: every lane's changed files, checks,
 * pull request, usage, and status, aggregated server-side for the owner.
 */
export function createParallelGroupGetHandler(deps = defaults) {
  return async function GET(
    _request: Request,
    { params }: { params: Promise<{ groupId: string }> }
  ) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;
    const { groupId } = await params;
    if (!isUuid(groupId))
      return Response.json({ error: "Invalid group" }, { status: 400 });
    const normalized = groupId.toLowerCase();
    let rows: Awaited<ReturnType<typeof loadParallelGroupRows>>;
    try {
      rows = await deps.loadRows({ userId, groupId: normalized });
    } catch (error) {
      console.error("[control/parallel] could not load group", error);
      return Response.json(
        { error: "Could not load these sessions. Try again." },
        { status: 500 }
      );
    }
    // Another user's group and a missing group look the same.
    if (rows.sessions.length === 0)
      return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json(
      summarizeParallelGroup({ groupId: normalized, ...rows })
    );
  };
}

export const GET = createParallelGroupGetHandler();
