import { supabaseAdmin } from "@/lib/supabase/admin";
import { FlowServiceError } from "./errors";
import type { FlowGraph } from "@/lib/types";
import type { FlowVersionRow } from "./server-types";
import { coerceGraph } from "./graph";
import type { FlowVersionDetail, FlowVersionSummary } from "./version-summary";

// Caller holds the flow activation lock, shared by publish and draft tests.
export async function saveFlowVersion(
  flowId: string,
  graph: FlowGraph,
  options: { isTest?: boolean } = {}
) {
  const isTest = options.isTest === true;
  const { data: latest, error: latestError } = await supabaseAdmin
    .from("flow_versions")
    .select("*")
    .eq("flow_id", flowId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestError)
    throw new FlowServiceError(
      "FLOW_STORAGE_FAILED",
      "Could not read workflow versions.",
      { cause: latestError }
    );
  // Draft-test retries and new inputs can share an identical immutable graph.
  // Publishing still always creates a new version.
  if (
    isTest &&
    latest?.is_test === true &&
    JSON.stringify(coerceGraph(latest.graph)) ===
      JSON.stringify(coerceGraph(graph))
  ) {
    return latest as FlowVersionRow;
  }
  const { data, error } = await supabaseAdmin
    .from("flow_versions")
    .insert({
      flow_id: flowId,
      version_number: (latest?.version_number ?? 0) + 1,
      graph,
      ...(isTest ? { is_test: true } : {}),
    })
    .select("*")
    .single();
  if (error)
    throw new FlowServiceError(
      "FLOW_STORAGE_FAILED",
      "Could not save the workflow version.",
      { cause: error }
    );
  return data as FlowVersionRow;
}

/**
 * Every published version of a flow, newest first. Draft-test snapshots share
 * the table and the numbering but nobody published them, so they are left
 * out. Callers check ownership of the flow first.
 */
export async function listPublishedFlowVersions(
  flowId: string
): Promise<FlowVersionSummary[]> {
  const { data, error } = await supabaseAdmin
    .from("flow_versions")
    .select("id, flow_id, version_number, created_at")
    .eq("flow_id", flowId)
    .eq("is_test", false)
    .order("version_number", { ascending: false });
  if (error)
    throw new FlowServiceError(
      "FLOW_STORAGE_FAILED",
      "Could not read workflow versions.",
      { cause: error }
    );
  return ((data ?? []) as FlowVersionSummary[]).map((row) => ({
    id: row.id,
    flow_id: row.flow_id,
    version_number: row.version_number,
    created_at: row.created_at,
  }));
}

/**
 * One published version of a flow with its graph, or null when the flow has
 * no published version by that id. Callers check ownership of the flow first.
 */
export async function getPublishedFlowVersion(
  flowId: string,
  versionId: string
): Promise<FlowVersionDetail | null> {
  const { data, error } = await supabaseAdmin
    .from("flow_versions")
    .select("id, flow_id, version_number, graph, created_at")
    .eq("flow_id", flowId)
    .eq("id", versionId)
    .eq("is_test", false)
    .maybeSingle();
  if (error)
    throw new FlowServiceError(
      "FLOW_STORAGE_FAILED",
      "Could not read the workflow version.",
      { cause: error }
    );
  if (!data) return null;
  const row = data as FlowVersionRow;
  return {
    id: row.id,
    flow_id: row.flow_id,
    version_number: row.version_number,
    graph: coerceGraph(row.graph),
    created_at: row.created_at,
  };
}
