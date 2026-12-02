import type { FlowGraph } from "@/lib/types";

/**
 * A published version as `GET /api/flows/[id]/versions` lists it. The menu
 * needs no graph, so the list stays small however often a flow is published.
 */
export type FlowVersionSummary = {
  id: string;
  flow_id: string;
  version_number: number;
  created_at: string;
};

/** One version with its graph, from `GET /api/flows/[id]/versions/[versionId]`. */
export type FlowVersionDetail = FlowVersionSummary & { graph: FlowGraph };

export type FlowVersionsResponse = {
  versions: FlowVersionSummary[];
  published_version_id: string | null;
};

export type FlowVersionResponse = { version: FlowVersionDetail };
